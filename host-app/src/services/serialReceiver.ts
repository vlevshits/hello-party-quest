import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";

import { ButtonAnimationMode, ButtonHardwareAction, ConnectionMode, TauriEventName } from "../types/enums";

export { ConnectionMode };

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function isValidBoxId(boxId: unknown): boxId is number {
  return typeof boxId === "number" && Number.isInteger(boxId) && boxId >= 1 && boxId <= 10;
}

export interface ButtonEventPayload {
  box_id: number;
  status: string;
}

export interface BleDeviceInfo {
  id: string;
  name: string;
  rssi?: number;
}

export class SerialReceiverService {
  private isConnected: boolean = false;
  private selectedPort: string = "";
  private connectionMode: ConnectionMode = ConnectionMode.Serial;
  private lastPingTime: number | null = null;
  private browserButtonListeners = new Set<(payload: ButtonEventPayload) => void>();
  private browserSerialRxListeners = new Set<(rawLine: string) => void>();
  private browserDisconnectListeners = new Set<() => void>();

  public getIsConnected(): boolean {
    return this.isConnected;
  }

  public getSelectedPort(): string {
    return this.selectedPort;
  }

  public getConnectionMode(): ConnectionMode {
    return this.connectionMode;
  }

  public setConnectionMode(mode: ConnectionMode): void {
    this.connectionMode = mode;
  }

  public getLastPingTime(): number | null {
    return this.lastPingTime;
  }

  public setLastPingTime(time: number | null): void {
    this.lastPingTime = time;
  }

  // ── Connection Management ──────────────────────────────────────────────────

  public async listPorts(): Promise<string[]> {
    if (!isTauriRuntime()) return [];
    return await invoke<string[]>("list_serial_ports");
  }

  public async listBleDevices(): Promise<BleDeviceInfo[]> {
    if (!isTauriRuntime()) return [];
    return await invoke<BleDeviceInfo[]>("list_ble_devices");
  }

  public async connectPort(portName: string): Promise<string> {
    const res = await invoke<string>("connect_serial_port", { portName });
    this.isConnected = true;
    this.selectedPort = portName;
    this.connectionMode = ConnectionMode.Serial;
    return res;
  }

  public async connectBleDevice(deviceId: string, deviceName?: string): Promise<string> {
    const res = await invoke<string>("connect_ble_device", { deviceId });
    this.isConnected = true;
    this.selectedPort = deviceName || deviceId;
    this.connectionMode = ConnectionMode.Ble;
    return res;
  }

  public async disconnectPort(): Promise<void> {
    try {
      await invoke("disconnect_ble_device");
    } catch (_) { }
    try {
      await invoke("disconnect_serial_port");
    } catch (_) { }
    this.isConnected = false;
  }

  public async disconnectBleDevice(): Promise<void> {
    try {
      await invoke("disconnect_ble_device");
    } catch (_) { }
    this.isConnected = false;
  }

  public async sendRawCommand(cmd: string): Promise<void> {
    if (!this.isConnected) return;
    if (this.connectionMode === ConnectionMode.Ble) {
      await invoke("send_ble_cmd", { cmd });
    } else {
      await invoke("send_serial_cmd", { cmd });
    }
  }

  // ── Compound & Atomic Configuration Commands ───────────────────────────────

  /** Configure color, animation mode, and optional lock state in one atomic command */
  public async configBox(
    boxId: number,
    r: number,
    g: number,
    b: number,
    animMode: ButtonAnimationMode | string = ButtonAnimationMode.Breathing,
    locked?: boolean
  ): Promise<void> {
    const lockSuffix = locked !== undefined ? `:${locked ? 1 : 0}` : "";
    await this.sendRawCommand(`CONFIG_BOX:${boxId}:${r},${g},${b}:${animMode}${lockSuffix}`);
  }

  /** Hex helper for configBox */
  public async configBoxHex(
    boxId: number,
    hexColor: string,
    animMode: ButtonAnimationMode | string = ButtonAnimationMode.Breathing,
    locked?: boolean
  ): Promise<void> {
    const hex = hexColor.replace("#", "");
    const r = parseInt(hex.slice(0, 2), 16) || 0;
    const g = parseInt(hex.slice(2, 4), 16) || 0;
    const b = parseInt(hex.slice(4, 6), 16) || 0;
    await this.configBox(boxId, r, g, b, animMode, locked);
  }

  /** Bulk configure all active button boxes at once */
  public async configAll(
    r: number,
    g: number,
    b: number,
    animMode: ButtonAnimationMode | string = ButtonAnimationMode.Breathing,
    locked?: boolean
  ): Promise<void> {
    const lockSuffix = locked !== undefined ? `:${locked ? 1 : 0}` : "";
    await this.sendRawCommand(`CONFIG_ALL:${r},${g},${b}:${animMode}${lockSuffix}`);
  }

  /** Bulk configure all active button boxes with Hex color */
  public async configAllHex(
    hexColor: string,
    animMode: ButtonAnimationMode | string = ButtonAnimationMode.Breathing,
    locked?: boolean
  ): Promise<void> {
    const hex = hexColor.replace("#", "");
    const r = parseInt(hex.slice(0, 2), 16) || 0;
    const g = parseInt(hex.slice(2, 4), 16) || 0;
    const b = parseInt(hex.slice(4, 6), 16) || 0;
    await this.configAll(r, g, b, animMode, locked);
  }

  /** Set animation mode for a specific button box without changing its RGB color */
  public async setAnimation(
    boxId: number,
    animMode: ButtonAnimationMode | string
  ): Promise<void> {
    await this.sendRawCommand(`SET_ANIM:${boxId}:${animMode}`);
  }

  /** Set animation mode for all connected button boxes */
  public async setAnimationAll(
    animMode: ButtonAnimationMode | string
  ): Promise<void> {
    await this.sendRawCommand(`SET_ANIM_ALL:${animMode}`);
  }

  // ── Multi-Button Macro Commands ────────────────────────────────────────────

  /** Freeze all button inputs and drop brightness to calm standby amber */
  public async pauseAll(): Promise<void> {
    await this.sendRawCommand("PAUSE_ALL");
  }

  /** Restore pre-pause button states, colors, and animations */
  public async resumeAll(): Promise<void> {
    await this.sendRawCommand("RESUME_ALL");
  }

  /** Synchronized game countdown / get-ready trigger across all boxes */
  public async stageReady(r: number = 255, g: number = 0, b: number = 0): Promise<void> {
    await this.sendRawCommand(`STAGE_READY:${r},${g},${b}`);
  }

  /** Synchronized game GO! trigger across all boxes */
  public async stageGo(r: number = 0, g: number = 255, b: number = 0): Promise<void> {
    await this.sendRawCommand(`STAGE_GO:${r},${g},${b}`);
  }

  /** Restore all boxes to their persistent standby colors and animations */
  public async restoreStandby(): Promise<void> {
    await this.sendRawCommand("RESTORE_STANDBY");
  }

  /** Highlight winning box and lock/dim all other boxes */
  public async highlightWinner(
    boxId: number,
    r: number = 0,
    g: number = 255,
    b: number = 0
  ): Promise<void> {
    await this.sendRawCommand(`HIGHLIGHT_WINNER:${boxId}:${r},${g},${b}`);
  }

  /** Activate a single target box (e.g. Whack-a-Mole / Simon) and dim others */
  public async soloActive(
    boxId: number,
    r: number,
    g: number,
    b: number,
    animMode: ButtonAnimationMode | string = ButtonAnimationMode.Still
  ): Promise<void> {
    await this.sendRawCommand(`SOLO_ACTIVE:${boxId}:${r},${g},${b}:${animMode}`);
  }

  /** Identify a physical button on the table by strobing it in white while dimming all others */
  public async probeBox(boxId: number): Promise<void> {
    await this.sendRawCommand(`PROBE:${boxId}`);
  }

  /** Stop probing and restore all devices to their previous state */
  public async unprobe(): Promise<void> {
    await this.sendRawCommand("UNPROBE");
  }

  // ── Legacy Primitive Serial / BLE Commands ─────────────────────────────────

  /** Set RGB color of a specific button box (with optional animation mode) */
  public async setColor(
    boxId: number,
    r: number,
    g: number,
    b: number,
    animMode?: ButtonAnimationMode | string
  ): Promise<void> {
    const animSuffix = animMode ? `:${animMode}` : "";
    await this.sendRawCommand(`SET_COLOR:${boxId}:${r},${g},${b}${animSuffix}`);
  }

  /** Convert hex color string to RGB and set color */
  public async setHexColor(
    boxId: number,
    hexColor: string,
    animMode?: ButtonAnimationMode | string
  ): Promise<void> {
    const hex = hexColor.replace("#", "");
    const r = parseInt(hex.slice(0, 2), 16) || 0;
    const g = parseInt(hex.slice(2, 4), 16) || 0;
    const b = parseInt(hex.slice(4, 6), 16) || 0;
    await this.setColor(boxId, r, g, b, animMode);
  }

  /** Lock a box to prevent active presses */
  public async lockBox(boxId: number): Promise<void> {
    await this.sendRawCommand(`LOCK:${boxId}`);
  }

  /** Lock all connected button boxes */
  public async lockAll(): Promise<void> {
    await this.sendRawCommand("LOCK_ALL");
  }

  /** Lock all connected button boxes except for specified box ID */
  public async lockOthers(exceptBoxId: number): Promise<void> {
    await this.sendRawCommand(`LOCK_OTHERS:${exceptBoxId}`);
  }

  /** Unlock a box to allow active presses */
  public async unlockBox(boxId: number): Promise<void> {
    await this.sendRawCommand(`UNLOCK:${boxId}`);
  }

  /** Unlock all connected button boxes */
  public async unlockAll(): Promise<void> {
    await this.sendRawCommand("UNLOCK_ALL");
  }

  /** Unregister a box from receiver registry */
  public async unregisterBox(boxId: number): Promise<void> {
    await this.sendRawCommand(`UNREGISTER:${boxId}`);
  }

  /** Request current box registry dump from receiver */
  public async listDevices(): Promise<void> {
    await this.sendRawCommand("LIST_DEVICES");
  }

  /** Send RESET_ALL to drop all active devices in receiver NVS and force re-registration */
  public async resetAllDevices(): Promise<void> {
    await this.sendRawCommand("RESET_ALL");
  }

  /** Emulate physical button press for a box ID */
  public async emulateButtonPress(boxId: number): Promise<void> {
    if (!isValidBoxId(boxId)) return;
    if (isTauriRuntime()) {
      try {
        await invoke("emulate_button_press", { boxId });
        return;
      } catch {
        // Fallback to in-memory browser event dispatch below
      }
    }
    const payload: ButtonEventPayload = {
      box_id: boxId,
      status: ButtonHardwareAction.Pressed,
    };
    this.browserButtonListeners.forEach((listener) => listener(payload));
  }

  // ── Event Listener Subscriptions ────────────────────────────────────────────

  public async onButtonEvent(
    callback: (payload: ButtonEventPayload) => void
  ): Promise<UnlistenFn> {
    const wrapped = (payload: ButtonEventPayload) => {
      if (!payload || !isValidBoxId(payload.box_id)) return;
      callback(payload);
    };
    this.browserButtonListeners.add(wrapped);

    if (!isTauriRuntime()) {
      return () => {
        this.browserButtonListeners.delete(wrapped);
      };
    }

    const unlistenTauri = await listen<ButtonEventPayload>(TauriEventName.ButtonEvent, (event) => {
      wrapped(event.payload);
    });
    return () => {
      this.browserButtonListeners.delete(wrapped);
      unlistenTauri();
    };
  }

  public async onSerialRx(
    callback: (rawLine: string) => void
  ): Promise<UnlistenFn> {
    this.browserSerialRxListeners.add(callback);
    if (!isTauriRuntime()) {
      return () => {
        this.browserSerialRxListeners.delete(callback);
      };
    }
    const unlistenTauri = await listen<string>(TauriEventName.SerialRx, (event) => {
      this.lastPingTime = Date.now();
      callback(event.payload);
    });
    return () => {
      this.browserSerialRxListeners.delete(callback);
      unlistenTauri();
    };
  }

  public async onDisconnected(
    callback: () => void
  ): Promise<UnlistenFn> {
    this.browserDisconnectListeners.add(callback);
    if (!isTauriRuntime()) {
      return () => {
        this.browserDisconnectListeners.delete(callback);
      };
    }
    const unlistenTauri = await listen(TauriEventName.SerialDisconnected, () => {
      this.isConnected = false;
      callback();
    });
    return () => {
      this.browserDisconnectListeners.delete(callback);
      unlistenTauri();
    };
  }
}

export const serialReceiver = new SerialReceiverService();

import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";

export interface ButtonEventPayload {
  box_id: number;
  status: string;
}

export type ConnectionMode = "serial" | "ble";

export interface BleDeviceInfo {
  id: string;
  name: string;
  rssi?: number;
}

export class SerialReceiverService {
  private isConnected: boolean = false;
  private selectedPort: string = "";
  private connectionMode: ConnectionMode = "serial";
  private lastPingTime: number | null = null;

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
    return await invoke<string[]>("list_serial_ports");
  }

  public async listBleDevices(): Promise<BleDeviceInfo[]> {
    return await invoke<BleDeviceInfo[]>("list_ble_devices");
  }

  public async connectPort(portName: string): Promise<string> {
    const res = await invoke<string>("connect_serial_port", { portName });
    this.isConnected = true;
    this.selectedPort = portName;
    this.connectionMode = "serial";
    return res;
  }

  public async connectBleDevice(deviceId: string, deviceName?: string): Promise<string> {
    const res = await invoke<string>("connect_ble_device", { deviceId });
    this.isConnected = true;
    this.selectedPort = deviceName || deviceId;
    this.connectionMode = "ble";
    return res;
  }

  public async disconnectPort(): Promise<void> {
    try {
      await invoke("disconnect_ble_device");
    } catch (_) {}
    try {
      await invoke("disconnect_serial_port");
    } catch (_) {}
    this.isConnected = false;
  }

  public async disconnectBleDevice(): Promise<void> {
    try {
      await invoke("disconnect_ble_device");
    } catch (_) {}
    this.isConnected = false;
  }

  public async sendRawCommand(cmd: string): Promise<void> {
    if (!this.isConnected) return;
    if (this.connectionMode === "ble") {
      await invoke("send_ble_cmd", { cmd });
    } else {
      await invoke("send_serial_cmd", { cmd });
    }
  }

  // ── Primitive Serial / BLE Commands ─────────────────────────────────────────

  /** Set RGB color of a specific button box */
  public async setColor(boxId: number, r: number, g: number, b: number): Promise<void> {
    await this.sendRawCommand(`SET_COLOR:${boxId}:${r},${g},${b}`);
  }

  /** Convert hex color string to RGB and set color */
  public async setHexColor(boxId: number, hexColor: string): Promise<void> {
    const hex = hexColor.replace("#", "");
    const r = parseInt(hex.slice(0, 2), 16) || 0;
    const g = parseInt(hex.slice(2, 4), 16) || 0;
    const b = parseInt(hex.slice(4, 6), 16) || 0;
    await this.setColor(boxId, r, g, b);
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
    await invoke("emulate_button_press", { boxId });
  }

  // ── Event Listener Subscriptions ────────────────────────────────────────────

  public async onButtonEvent(
    callback: (payload: ButtonEventPayload) => void
  ): Promise<UnlistenFn> {
    return await listen<ButtonEventPayload>("button-event", (event) => {
      callback(event.payload);
    });
  }

  public async onSerialRx(
    callback: (rawLine: string) => void
  ): Promise<UnlistenFn> {
    return await listen<string>("serial-rx", (event) => {
      this.lastPingTime = Date.now();
      callback(event.payload);
    });
  }

  public async onDisconnected(
    callback: () => void
  ): Promise<UnlistenFn> {
    return await listen("serial-disconnected", () => {
      this.isConnected = false;
      callback();
    });
  }
}

export const serialReceiver = new SerialReceiverService();

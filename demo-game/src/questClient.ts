import {
  AckMessage,
  ClientCommand,
  ClientMessage,
  ControllerInfo,
  ErrorCode,
  HealthResponse,
  HelloAckData,
  PROTOCOL_VERSION,
  PongAckData,
  ServerMessage,
  StateSnapshot,
} from "./protocol";

export type ConnectionPhase =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting";

export interface TrafficEntry {
  id: number;
  dir: "tx" | "rx";
  tsMs: number;
  summary: string;
  json: string;
}

export interface QuestClientConfig {
  host: string;
  port: number;
  clientName: string;
  token?: string;
}

export class DriverError extends Error {
  readonly code: ErrorCode | "client_error";
  constructor(code: ErrorCode | "client_error", message: string) {
    super(message);
    this.name = "DriverError";
    this.code = code;
  }
}

type PendingEntry = {
  resolve: (ack: AckMessage) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

const BACKOFF_MS = [500, 1000, 2000, 5000] as const;
const MAX_TRAFFIC = 80;
const REQUEST_TIMEOUT_MS = 8000;

export class QuestClient {
  private ws: WebSocket | null = null;
  private config: QuestClientConfig | null = null;
  private seq = 0;
  private trafficSeq = 0;
  private pending = new Map<string, PendingEntry>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempt = 0;
  private manualDisconnect = false;
  private unloadBound = false;

  phase: ConnectionPhase = "disconnected";
  clientId: string | null = null;
  health: HealthResponse | null = null;
  snapshot: StateSnapshot | null = null;
  lastError: string | null = null;
  lastPingRttMs: number | null = null;
  lastServerTsMs: number | null = null;
  traffic: TrafficEntry[] = [];

  onStateChange?: () => void;
  onServerEvent?: (msg: ServerMessage) => void;

  static async probeHealth(host: string, port: number): Promise<HealthResponse> {
    const cleanHost = host.trim() || "127.0.0.1";
    const resp = await fetch(`http://${cleanHost}:${port}/health`, {
      method: "GET",
    });
    if (!resp.ok) {
      throw new DriverError(
        "client_error",
        `Проверка /health завершилась с кодом HTTP ${resp.status}`,
      );
    }
    return (await resp.json()) as HealthResponse;
  }

  async connect(cfg: QuestClientConfig): Promise<HelloAckData> {
    this.clearReconnectTimer();
    this.manualDisconnect = false;
    this.config = { ...cfg, host: cfg.host.trim() || "127.0.0.1" };
    this.lastError = null;
    this.phase = "connecting";
    this.emitChange();

    if (!this.unloadBound && typeof window !== "undefined") {
      this.unloadBound = true;
      window.addEventListener("beforeunload", this.handleBeforeUnload);
    }

    return this.openSocketAndHello();
  }

  private async openSocketAndHello(): Promise<HelloAckData> {
    const cfg = this.config;
    if (!cfg) {
      throw new DriverError("client_error", "Отсутствуют настройки подключения");
    }

    this.closeSocketSilently();

    try {
      const health = await QuestClient.probeHealth(cfg.host, cfg.port);
      this.health = health;
      if (!health.ok) {
        throw new DriverError("client_error", "Драйвер вернул ok=false");
      }
      if (health.protocol_version !== PROTOCOL_VERSION) {
        throw new DriverError(
          "invalid_params",
          `Несовпадение версии протокола: ожидалась v${PROTOCOL_VERSION}, получена v${health.protocol_version}`,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Драйвер недоступен";
      this.lastError = msg;
      this.phase = "disconnected";
      this.emitChange();
      throw err;
    }

    const wsUrl = `ws://${cfg.host}:${cfg.port}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    await new Promise<void>((resolve, reject) => {
      const onOpen = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new DriverError("client_error", `Не удалось подключиться к ${wsUrl}`));
      };
      const onClose = (ev: CloseEvent) => {
        cleanup();
        reject(
          new DriverError(
            "client_error",
            `WebSocket закрылся при подключении (код ${ev.code})`,
          ),
        );
      };
      const cleanup = () => {
        ws.removeEventListener("open", onOpen);
        ws.removeEventListener("error", onError);
        ws.removeEventListener("close", onClose);
      };
      ws.addEventListener("open", onOpen);
      ws.addEventListener("error", onError);
      ws.addEventListener("close", onClose);
    });

    ws.addEventListener("message", (ev) => {
      if (typeof ev.data === "string") {
        this.handleRawMessage(ev.data);
      }
    });

    ws.addEventListener("close", (ev) => {
      this.handleSocketClosed(ev);
    });

    const helloAck = await this.send({
      type: "hello",
      client_name: cfg.clientName,
      protocol_version: PROTOCOL_VERSION,
      token: cfg.token?.trim() ? cfg.token.trim() : null,
    });

    const helloData = helloAck.data as HelloAckData | null | undefined;
    if (!helloData || !helloData.client_id || !helloData.state) {
      throw new DriverError("client_error", "Некорректный ответ hello ack");
    }

    this.clientId = helloData.client_id;
    this.snapshot = helloData.state;
    this.phase = "connected";
    this.reconnectAttempt = 0;
    this.lastError = null;
    this.emitChange();
    return helloData;
  }

  private handleBeforeUnload = (): void => {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.isController()) {
      try {
        this.ws.send(
          JSON.stringify({
            type: "release_control",
            restore_standby: true,
            req_id: `bye-${++this.seq}`,
          }),
        );
      } catch {
        // Ignore errors during page teardown
      }
    }
  };

  private handleSocketClosed(ev: CloseEvent): void {
    this.ws = null;
    this.rejectAllPending(
      new DriverError("client_error", `Соединение закрыто (код ${ev.code})`),
    );

    if (this.manualDisconnect) {
      this.phase = "disconnected";
      this.clientId = null;
      this.emitChange();
      return;
    }

    // 4001 indicates unauthorized LAN PIN; stop auto-retrying so user can fix PIN
    if (ev.code === 4001) {
      this.phase = "disconnected";
      this.clientId = null;
      this.lastError = "Ошибка авторизации: проверьте 6-значный LAN PIN";
      this.emitChange();
      return;
    }

    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.manualDisconnect || !this.config) return;
    this.clearReconnectTimer();
    const idx = Math.min(this.reconnectAttempt, BACKOFF_MS.length - 1);
    const delay = BACKOFF_MS[idx];
    this.reconnectAttempt += 1;
    this.phase = "reconnecting";
    this.emitChange();

    this.reconnectTimer = setTimeout(async () => {
      if (this.manualDisconnect) return;
      try {
        await this.openSocketAndHello();
      } catch {
        if (!this.manualDisconnect && this.phase !== "disconnected") {
          this.scheduleReconnect();
        } else if (!this.manualDisconnect) {
          this.scheduleReconnect();
        }
      }
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocketSilently(): void {
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try {
        old.close(1000, "reconnect");
      } catch {
        // Ignore close errors
      }
    }
  }

  async disconnect(restoreStandby = true): Promise<void> {
    this.manualDisconnect = true;
    this.clearReconnectTimer();

    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.isController()) {
      try {
        await this.send({
          type: "release_control",
          restore_standby: restoreStandby,
        });
      } catch {
        // Best-effort release
      }
    }

    this.rejectAllPending(new DriverError("client_error", "Отключено"));
    this.closeSocketSilently();
    this.phase = "disconnected";
    this.clientId = null;
    this.snapshot = null;
    this.emitChange();
  }

  isConnected(): boolean {
    return (
      this.phase === "connected" &&
      this.ws !== null &&
      this.ws.readyState === WebSocket.OPEN
    );
  }

  isController(): boolean {
    return Boolean(
      this.clientId &&
        this.snapshot?.controller &&
        this.snapshot.controller.client_id === this.clientId,
    );
  }

  async claimControl(force = false): Promise<ControllerInfo> {
    const ack = await this.send({ type: "claim_control", force });
    const info = ack.data as ControllerInfo;
    if (this.snapshot && info) {
      this.snapshot = { ...this.snapshot, controller: info };
      this.emitChange();
    }
    return info;
  }

  async releaseControl(restoreStandby = true): Promise<void> {
    await this.send({ type: "release_control", restore_standby: restoreStandby });
    if (this.snapshot) {
      this.snapshot = { ...this.snapshot, controller: null };
      this.emitChange();
    }
  }

  async ping(): Promise<{ rttMs: number; serverTsMs: number }> {
    const start = performance.now();
    const ack = await this.send({ type: "ping" });
    const rttMs = Math.round(performance.now() - start);
    const data = ack.data as PongAckData | undefined;
    const serverTsMs = data?.server_ts_ms ?? ack.ts_ms;
    this.lastPingRttMs = rttMs;
    this.lastServerTsMs = serverTsMs;
    this.emitChange();
    return { rttMs, serverTsMs };
  }

  send(cmd: ClientCommand): Promise<AckMessage> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(
        new DriverError("not_connected", "WebSocket не подключён"),
      );
    }

    const req_id = `q-${++this.seq}`;
    const payload: ClientMessage = { ...cmd, req_id };
    const raw = JSON.stringify(payload);
    this.recordTraffic("tx", cmd.type, raw);

    return new Promise<AckMessage>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(req_id)) {
          this.pending.delete(req_id);
          reject(
            new DriverError(
              "client_error",
              `Истёк таймаут ожидания ответа на ${cmd.type}`,
            ),
          );
        }
      }, REQUEST_TIMEOUT_MS);

      this.pending.set(req_id, { resolve, reject, timer });
      try {
        this.ws!.send(raw);
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(req_id);
        reject(
          err instanceof Error
            ? err
            : new DriverError("client_error", "Ошибка отправки в WebSocket"),
        );
      }
    });
  }

  private rejectAllPending(err: Error): void {
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    this.pending.clear();
  }

  private handleRawMessage(raw: string): void {
    let msg: ServerMessage;
    try {
      msg = JSON.parse(raw) as ServerMessage;
    } catch {
      return;
    }

    this.recordTraffic("rx", this.describeServerMessage(msg), raw);
    this.applySnapshotUpdate(msg);

    if ((msg.type === "ack" || msg.type === "error") && msg.req_id) {
      const entry = this.pending.get(msg.req_id);
      if (entry) {
        this.pending.delete(msg.req_id);
        clearTimeout(entry.timer);
        if (msg.type === "error") {
          this.lastError = `${msg.code}: ${msg.message}`;
          entry.reject(new DriverError(msg.code, msg.message));
        } else {
          entry.resolve(msg);
        }
        this.emitChange();
        return;
      }
    }

    if (msg.type === "error") {
      this.lastError = `${msg.code}: ${msg.message}`;
    }

    this.onServerEvent?.(msg);
    this.emitChange();
  }

  private applySnapshotUpdate(msg: ServerMessage): void {
    switch (msg.type) {
      case "state_snapshot": {
        const { type: _t, ts_ms: _ts, ...snap } = msg;
        this.snapshot = snap;
        break;
      }
      case "device_connected": {
        if (!this.snapshot) break;
        const others = this.snapshot.devices.filter(
          (d) => d.box_id !== msg.device.box_id,
        );
        const devices = [...others, msg.device].sort(
          (a, b) => a.box_id - b.box_id,
        );
        this.snapshot = { ...this.snapshot, devices };
        break;
      }
      case "device_updated": {
        if (!this.snapshot) break;
        const exists = this.snapshot.devices.some(
          (d) => d.box_id === msg.device.box_id,
        );
        const devices = exists
          ? this.snapshot.devices.map((d) =>
              d.box_id === msg.device.box_id ? msg.device : d,
            )
          : [...this.snapshot.devices, msg.device].sort(
              (a, b) => a.box_id - b.box_id,
            );
        this.snapshot = { ...this.snapshot, devices };
        break;
      }
      case "device_unregistered": {
        if (!this.snapshot) break;
        this.snapshot = {
          ...this.snapshot,
          devices: this.snapshot.devices.filter((d) => d.box_id !== msg.box_id),
        };
        break;
      }
      case "transport_changed": {
        if (!this.snapshot) break;
        this.snapshot = { ...this.snapshot, transport: msg.transport };
        break;
      }
      case "control_changed": {
        if (!this.snapshot) break;
        this.snapshot = {
          ...this.snapshot,
          controller: msg.controller ?? null,
        };
        break;
      }
      case "control_revoked": {
        if (!this.snapshot) break;
        this.snapshot = { ...this.snapshot, controller: msg.new_controller };
        break;
      }
      case "ack": {
        if (msg.command === "pause_all" && this.snapshot) {
          this.snapshot = { ...this.snapshot, paused: true };
        } else if (
          (msg.command === "resume_all" || msg.command === "restore_standby") &&
          this.snapshot
        ) {
          this.snapshot = {
            ...this.snapshot,
            paused: false,
            probing_box_id:
              msg.command === "restore_standby"
                ? null
                : this.snapshot.probing_box_id,
          };
        } else if (msg.command === "unprobe" && this.snapshot) {
          this.snapshot = { ...this.snapshot, probing_box_id: null };
        }
        break;
      }
      default:
        break;
    }
  }

  private describeServerMessage(msg: ServerMessage): string {
    switch (msg.type) {
      case "ack":
        return `ack(${msg.command})`;
      case "error":
        return `error(${msg.code})`;
      case "button_pressed":
      case "button_locked_attempt":
      case "button_released":
      case "button_long_press":
        return `${msg.type}#${msg.box_id}`;
      case "device_connected":
      case "device_updated":
        return `${msg.type}#${msg.device.box_id}`;
      case "control_changed":
        return `control_changed(${msg.reason})`;
      default:
        return msg.type;
    }
  }

  private recordTraffic(dir: "tx" | "rx", summary: string, json: string): void {
    const entry: TrafficEntry = {
      id: ++this.trafficSeq,
      dir,
      tsMs: Date.now(),
      summary,
      json,
    };
    this.traffic = [entry, ...this.traffic].slice(0, MAX_TRAFFIC);
  }

  clearTraffic(): void {
    this.traffic = [];
    this.emitChange();
  }

  private emitChange(): void {
    this.onStateChange?.();
  }
}

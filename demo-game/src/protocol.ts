/**
 * Typed Quest Hub Hardware Driver v1 protocol models.
 * Mirrors `questhub://protocol/schema.json` (Draft 2020-12).
 */

export const PROTOCOL_VERSION = 1 as const;

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export type AnimationMode =
  | "breathing"
  | "still"
  | "circle"
  | "rainbow"
  | "sparkle"
  | "pulse"
  | "progress"
  | "quadrants"
  | "strobe"
  | "chase_dual"
  | "confetti";

export type BoxStatus = "idle" | "pressed" | "locked" | "unregistered";

export type TransportState =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "test_mode";

export type TransportKind = "none" | "serial" | "ble" | "test_mode";

export interface TransportStatus {
  state: TransportState;
  kind: TransportKind;
  target?: string | null;
  display_name?: string | null;
  reconnect_attempt: number;
  last_rx_ms?: number | null;
  error?: string | null;
  hub_fw_version?: string | null;
}

export interface ControllerInfo {
  client_id: string;
  client_name: string;
  claimed_at_ms: number;
}

export interface DeviceState {
  box_id: number;
  name?: string | null;
  online: boolean;
  status: BoxStatus;
  locked: boolean;
  color: RgbColor;
  animation: AnimationMode;
  brightness: number;
  anim_param: number;
  fw_version?: string | null;
  last_seen_ms: number;
}

export interface StateSnapshot {
  protocol_version: number;
  driver_version: string;
  transport: TransportStatus;
  controller?: ControllerInfo | null;
  test_mode: boolean;
  paused: boolean;
  probing_box_id?: number | null;
  devices: DeviceState[];
}

export interface HealthResponse {
  ok: boolean;
  protocol_version: number;
  driver_version: string;
  transport_connected: boolean;
  transport_kind: TransportKind;
  test_mode: boolean;
  auth_required: boolean;
}

export type ErrorCode =
  | "unauthorized"
  | "control_held_by_another"
  | "invalid_params"
  | "invalid_box_id"
  | "not_connected"
  | "transport_error"
  | "unsupported_command"
  | "payload_too_large";

export type ControlChangeReason =
  | "claimed"
  | "auto_claimed"
  | "forced"
  | "released"
  | "disconnected";

export type SystemSeverity = "info" | "warning" | "error";

export type EmulateEventKind = "pressed" | "released" | "long_press";

export type ClientCommand =
  | {
      type: "hello";
      client_name: string;
      protocol_version: number;
      token?: string | null;
      subscribe_raw?: boolean;
    }
  | { type: "ping" }
  | { type: "get_state" }
  | { type: "claim_control"; force?: boolean }
  | { type: "release_control"; restore_standby?: boolean }
  | { type: "stage_ready"; color?: RgbColor | null }
  | { type: "stage_go"; color?: RgbColor | null }
  | { type: "highlight_winner"; box_id: number; color?: RgbColor | null }
  | {
      type: "solo_active";
      box_id: number;
      color: RgbColor;
      animation: AnimationMode;
    }
  | { type: "lock"; box_id: number }
  | { type: "lock_all" }
  | { type: "lock_others"; except_id: number }
  | { type: "unlock"; box_id: number }
  | { type: "unlock_all" }
  | { type: "pause_all" }
  | { type: "resume_all" }
  | { type: "restore_standby" }
  | {
      type: "set_color";
      box_id: number;
      color: RgbColor;
      animation?: AnimationMode | null;
    }
  | { type: "set_brightness"; brightness: number; box_id?: number | null }
  | { type: "set_param"; param: number; box_id?: number | null }
  | {
      type: "flash";
      box_id: number;
      color: RgbColor;
      duration_ms?: number | null;
      repeats?: number | null;
    }
  | { type: "probe"; box_id: number }
  | { type: "unprobe" }
  | { type: "emulate_event"; box_id: number; event: EmulateEventKind };

export type ClientMessage = ClientCommand & {
  req_id?: string | null;
};

export interface HelloAckData {
  client_id: string;
  state: StateSnapshot;
}

export interface PongAckData {
  pong: boolean;
  server_ts_ms: number;
}

export interface DevicesAckData {
  devices: DeviceState[];
}

export type AckData =
  | HelloAckData
  | PongAckData
  | DevicesAckData
  | ControllerInfo
  | StateSnapshot;

export interface AckMessage {
  type: "ack";
  req_id?: string | null;
  command: string;
  ts_ms: number;
  data?: AckData | null;
}

export interface ErrorMessage {
  type: "error";
  req_id?: string | null;
  command?: string | null;
  code: ErrorCode;
  message: string;
  ts_ms: number;
}

export type ServerMessage =
  | AckMessage
  | ErrorMessage
  | (StateSnapshot & { type: "state_snapshot"; ts_ms: number })
  | { type: "button_pressed"; ts_ms: number; box_id: number }
  | { type: "button_locked_attempt"; ts_ms: number; box_id: number }
  | { type: "button_released"; ts_ms: number; box_id: number }
  | { type: "button_long_press"; ts_ms: number; box_id: number }
  | { type: "device_connected"; ts_ms: number; device: DeviceState; is_new: boolean }
  | { type: "device_updated"; ts_ms: number; device: DeviceState }
  | { type: "device_unregistered"; ts_ms: number; box_id: number }
  | { type: "transport_changed"; ts_ms: number; transport: TransportStatus }
  | {
      type: "control_changed";
      ts_ms: number;
      controller?: ControllerInfo | null;
      reason: ControlChangeReason;
    }
  | { type: "control_revoked"; ts_ms: number; new_controller: ControllerInfo }
  | {
      type: "system_message";
      ts_ms: number;
      message: string;
      severity: SystemSeverity;
    }
  | { type: "raw_rx"; ts_ms: number; line: string };

# Quest Hub Game & E2E Testing Recipes

## 1. TypeScript WebSocket Client Helper

```ts
type Pending = { resolve: (v: any) => void; reject: (e: Error) => void };

export class QuestClient {
  private ws?: WebSocket;
  private seq = 0;
  private pending = new Map<string, Pending>();
  onEvent?: (msg: any) => void;

  async connect(url = "ws://127.0.0.1:4777/ws", clientName = "QuestGame", token?: string) {
    this.ws = new WebSocket(url);
    await new Promise<void>((res, rej) => {
      this.ws!.onopen = () => res();
      this.ws!.onerror = () => rej(new Error("Driver connection failed"));
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.req_id && this.pending.has(msg.req_id)) {
        const p = this.pending.get(msg.req_id)!;
        this.pending.delete(msg.req_id);
        msg.type === "error" ? p.reject(new Error(`${msg.code}: ${msg.message}`)) : p.resolve(msg);
      } else {
        this.onEvent?.(msg);
      }
    };
    return this.send({ type: "hello", client_name: clientName, protocol_version: 1, token });
  }

  send(cmd: Record<string, unknown>): Promise<any> {
    const req_id = `r-${++this.seq}`;
    return new Promise((resolve, reject) => {
      this.pending.set(req_id, { resolve, reject });
      this.ws!.send(JSON.stringify({ ...cmd, req_id }));
    });
  }
}
```

## 2. Game Loop Recipes

### A. Buzzer Duel (First Press Wins & Locks Others)
```ts
await client.send({ type: "claim_control" });
await client.send({ type: "stage_ready", color: { r: 255, g: 0, b: 0 } });

// Wait 2..4s, then open floor:
await client.send({ type: "stage_go", color: { r: 0, g: 255, b: 0 } });

let winner: number | null = null;
client.onEvent = async (msg) => {
  if (msg.type === "button_pressed" && winner === null) {
    winner = msg.box_id;
    await client.send({ type: "highlight_winner", box_id: winner });
    await client.send({ type: "set_animation", box_id: winner, animation: "confetti" });
  }
};
```

### B. Reaction Sprint (Countdown Progress + Timed Solo Target)
```ts
// Animate shared countdown with Progress Fill (0..255)
await client.send({ type: "set_animation_all", animation: "progress" });
for (let pct = 255; pct >= 0; pct -= 32) {
  await client.send({ type: "set_param", param: pct });
  await new Promise((r) => setTimeout(r, 250));
}

// Illuminate a single active target box and lock + black out the rest
const targetBox = 3;
await client.send({
  type: "solo_active",
  box_id: targetBox,
  color: { r: 0, g: 200, b: 255 },
  animation: "pulse",
});
```

### C. Quiz Answer Selection (`A / B / C / D` Quadrants & Locks)
```ts
const teamColors = [
  { box_id: 1, r: 59, g: 130, b: 246 },
  { box_id: 2, r: 16, g: 185, b: 129 },
  { box_id: 3, r: 245, g: 158, b: 11 },
  { box_id: 4, r: 239, g: 68, b: 68 },
];

for (const b of teamColors) {
  await client.send({
    type: "set_color",
    box_id: b.box_id,
    color: { r: b.r, g: b.g, b: b.b },
    animation: "breathing",
  });
  await client.send({ type: "unlock", box_id: b.box_id });
}

// On answer received for box_id: lock that box immediately to prevent double-submit
// await client.send({ type: "flash", box_id, color: { r: 255, g: 255, b: 255 }, duration_ms: 250, repeats: 2 });
// await client.send({ type: "lock", box_id });
```

### D. Simon Sequence Playback & Input Verification
```ts
async function playSimonStep(client: QuestClient, boxId: number, color: { r: number; g: number; b: number }) {
  await client.send({ type: "lock_all" });
  await client.send({ type: "flash", box_id: boxId, color, duration_ms: 400, repeats: 1 });
  await new Promise((r) => setTimeout(r, 500));
}
```

## 3. Automated E2E Test Recipe (Playwright + Test Mode)

Verify your web game end-to-end without hardware:

```ts
// Prerequisite: Driver running with Test Mode enabled (via tray, UI, or MCP set_test_mode)
const probe = await fetch("http://127.0.0.1:4777/health").then((r) => r.json());
if (!probe.test_mode) {
  throw new Error("Enable Test Mode first via MCP set_test_mode({ enabled: true, box_count: 4 })");
}

// Inside your Playwright test after opening your game page:
const helper = new QuestClient();
await helper.connect("ws://127.0.0.1:4777/ws", "PlaywrightDriver");

// If your game holds the Active Controller lease, use a helper observer or inject via MCP `emulate_button_event`.
// Or when testing unclaimed / self-owned rounds:
await helper.send({ type: "emulate_event", box_id: 2, event: "pressed" });
await helper.send({ type: "emulate_event", box_id: 2, event: "released" });
```

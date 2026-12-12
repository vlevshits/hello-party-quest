import { getCharacter, rgbToCss } from "./characters";
import { BoopBashGame, GameModeChoice, RoundTwist } from "./gameEngine";
import { DeviceState, PROTOCOL_VERSION, ServerMessage } from "./protocol";
import { QuestClient } from "./questClient";
import { CartoonSfx } from "./sfx";
import "./styles.css";

const client = new QuestClient();
const sfx = new CartoonSfx();
const game = new BoopBashGame(client, sfx);

let spyOpen = false;
let pinVisible = false;
let holdTimers = new Map<number, ReturnType<typeof setTimeout>>();

const root = document.getElementById("app")!;

root.innerHTML = `
  <div class="app-shell">
    <header class="comic-card topbar">
      <div class="brand">
        <div class="brand-badge" aria-hidden="true">🐸</div>
        <div>
          <h1 class="brand-title">BOOP! BASH</h1>
          <p class="brand-sub">Quest Hub Driver v${PROTOCOL_VERSION} Cartoon Arcade Demo</p>
        </div>
      </div>

      <div class="conn-bar">
        <div class="field-chip">
          <label for="cfg-host">Host</label>
          <input id="cfg-host" class="input-host" type="text" value="127.0.0.1" />
        </div>
        <div class="field-chip">
          <label for="cfg-port">Port</label>
          <input id="cfg-port" class="input-port" type="number" value="4777" min="1" max="65535" />
        </div>
        <div id="pin-wrap" class="field-chip hidden">
          <label for="cfg-pin">PIN</label>
          <input id="cfg-pin" class="input-pin" type="password" placeholder="6-digit" maxlength="12" />
        </div>
        <button id="btn-pin-toggle" class="btn btn-sm" type="button" title="Show/hide LAN PIN">🔑 PIN</button>
        <button id="btn-connect" class="btn btn-mint" type="button">Connect</button>
        <button id="btn-mute" class="btn btn-sm" type="button">🔊 SFX</button>
        <button id="btn-spy" class="btn btn-sm btn-sunny" type="button">🕵️ Protocol Spy</button>
      </div>

      <div id="header-pills" class="header-pills"></div>
    </header>

    <div id="banners" class="banners-stack"></div>
    <section id="arena" class="comic-card arena"></section>
    <section id="players-area"></section>
    <section id="spy-drawer" class="spy-drawer hidden"></section>
  </div>
`;

const hostInput = document.getElementById("cfg-host") as HTMLInputElement;
const portInput = document.getElementById("cfg-port") as HTMLInputElement;
const pinInput = document.getElementById("cfg-pin") as HTMLInputElement;
const pinWrap = document.getElementById("pin-wrap")!;
const btnPinToggle = document.getElementById("btn-pin-toggle")!;
const btnConnect = document.getElementById("btn-connect") as HTMLButtonElement;
const btnMute = document.getElementById("btn-mute")!;
const btnSpy = document.getElementById("btn-spy")!;
const headerPillsEl = document.getElementById("header-pills")!;
const bannersEl = document.getElementById("banners")!;
const arenaEl = document.getElementById("arena")!;
const playersAreaEl = document.getElementById("players-area")!;
const spyDrawerEl = document.getElementById("spy-drawer")!;

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function twistLabel(twist: RoundTwist): string {
  switch (twist) {
    case "dont_blink":
      return "👀 Twist 1: Don't Blink!";
    case "golden_snack":
      return "🍩 Twist 2: Golden Snack!";
    case "balloon":
      return "🎈 Twist 3: Pump the Balloon!";
  }
}

function renderMascotSvg(twist: RoundTwist): string {
  const { phase, winnerBoxId, inflatingSinceMs } = game.state;
  if (phase === "match_over") {
    return `
      <svg class="mascot-svg mascot-bounce" viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="80" r="68" fill="#FEF08A" stroke="#1E1B4B" stroke-width="5"/>
        <path d="M48 44 H112 V72 C112 95 98 108 80 108 C62 108 48 95 48 72 Z" fill="#FACC15" stroke="#1E1B4B" stroke-width="5"/>
        <path d="M48 52 H32 C28 74 38 82 48 80" fill="none" stroke="#1E1B4B" stroke-width="5" stroke-linecap="round"/>
        <path d="M112 52 H128 C132 74 122 82 112 80" fill="none" stroke="#1E1B4B" stroke-width="5" stroke-linecap="round"/>
        <rect x="72" y="108" width="16" height="18" fill="#FACC15" stroke="#1E1B4B" stroke-width="5"/>
        <rect x="54" y="126" width="52" height="14" rx="6" fill="#FB923C" stroke="#1E1B4B" stroke-width="5"/>
        <text x="80" y="82" text-anchor="middle" font-size="26">⭐</text>
      </svg>
    `;
  }

  if (twist === "golden_snack") {
    const cls = phase === "go_active" ? "mascot-bounce" : "";
    return `
      <svg class="mascot-svg ${cls}" viewBox="0 0 160 160" aria-hidden="true">
        <circle cx="80" cy="82" r="56" fill="#FACC15" stroke="#1E1B4B" stroke-width="5"/>
        <path d="M30 78 C35 45 60 32 80 32 C105 32 128 48 130 78 C118 86 105 74 92 84 C80 92 66 76 52 84 C40 90 34 84 30 78 Z" fill="#F472B6" stroke="#1E1B4B" stroke-width="5"/>
        <circle cx="80" cy="82" r="18" fill="#FFFBEB" stroke="#1E1B4B" stroke-width="5"/>
        <rect x="54" y="48" width="14" height="6" rx="3" transform="rotate(-20 54 48)" fill="#38BDF8" stroke="#1E1B4B" stroke-width="2"/>
        <rect x="92" y="46" width="14" height="6" rx="3" transform="rotate(24 92 46)" fill="#4ADE80" stroke="#1E1B4B" stroke-width="2"/>
        <rect x="104" y="64" width="14" height="6" rx="3" transform="rotate(-12 104 64)" fill="#FDE047" stroke="#1E1B4B" stroke-width="2"/>
        <text x="24" y="34" font-size="22">✨</text>
        <text x="122" y="36" font-size="22">✨</text>
      </svg>
    `;
  }

  if (twist === "balloon") {
    const pumping = Object.keys(inflatingSinceMs).length > 0;
    const scale = phase === "round_result" && winnerBoxId !== null ? 0.65 : pumping ? 1.12 : 0.92;
    const cls = pumping ? "mascot-wobble" : "mascot-bounce";
    return `
      <svg class="mascot-svg ${cls}" style="transform: scale(${scale})" viewBox="0 0 160 160" aria-hidden="true">
        <path d="M80 116 Q70 134 86 150" fill="none" stroke="#1E1B4B" stroke-width="4" stroke-linecap="round"/>
        <ellipse cx="80" cy="68" rx="46" ry="54" fill="#F472B6" stroke="#1E1B4B" stroke-width="5"/>
        <polygon points="80,118 71,128 89,128" fill="#EC4899" stroke="#1E1B4B" stroke-width="4"/>
        <ellipse cx="62" cy="48" rx="10" ry="18" transform="rotate(-20 62 48)" fill="#FBCFE8" opacity="0.85"/>
        <circle cx="65" cy="68" r="5" fill="#1E1B4B"/>
        <circle cx="95" cy="68" r="5" fill="#1E1B4B"/>
        <path d="M70 84 Q80 94 90 84" fill="none" stroke="#1E1B4B" stroke-width="4.5" stroke-linecap="round"/>
      </svg>
    `;
  }

  // Don't Blink Monster
  const isGo = phase === "go_active";
  const isReady = phase === "ready_wait";
  const bodyColor = isGo ? "#4ADE80" : isReady ? "#FB7185" : "#38BDF8";
  const cls = isGo ? "mascot-bounce" : isReady ? "mascot-wobble" : "";
  return `
    <svg class="mascot-svg ${cls}" viewBox="0 0 160 160" aria-hidden="true">
      <rect x="26" y="34" width="108" height="98" rx="38" fill="${bodyColor}" stroke="#1E1B4B" stroke-width="5"/>
      <circle cx="58" cy="72" r="${isGo ? 19 : 14}" fill="#FFFFFF" stroke="#1E1B4B" stroke-width="4.5"/>
      <circle cx="102" cy="72" r="${isGo ? 19 : 14}" fill="#FFFFFF" stroke="#1E1B4B" stroke-width="4.5"/>
      ${
        isReady
          ? `<line x1="44" y1="66" x2="72" y2="70" stroke="#1E1B4B" stroke-width="5" stroke-linecap="round"/>
             <line x1="88" y1="70" x2="116" y2="66" stroke="#1E1B4B" stroke-width="5" stroke-linecap="round"/>`
          : ""
      }
      <circle cx="58" cy="74" r="${isGo ? 8 : 6}" fill="#1E1B4B"/>
      <circle cx="102" cy="74" r="${isGo ? 8 : 6}" fill="#1E1B4B"/>
      <path d="${isGo ? "M56 102 Q80 124 104 102 Z" : "M60 105 Q80 112 100 105"}" fill="${isGo ? "#1E1B4B" : "none"}" stroke="#1E1B4B" stroke-width="5" stroke-linecap="round"/>
    </svg>
  `;
}

function renderHeader(): void {
  const connected = client.isConnected();
  btnConnect.textContent =
    client.phase === "connecting"
      ? "Connecting..."
      : client.phase === "reconnecting"
        ? "Reconnecting..."
        : connected
          ? "Disconnect"
          : "Connect";
  btnConnect.className = `btn ${connected ? "btn-danger" : "btn-mint"}`;

  btnMute.textContent = sfx.muted ? "🔇 Muted" : "🔊 SFX";
  pinWrap.classList.toggle("hidden", !pinVisible);

  const snap = client.snapshot;
  const pills: string[] = [];

  if (!connected) {
    pills.push(
      `<span class="pill pill-red">WS: ${esc(client.phase.toUpperCase())}</span>`,
    );
  } else if (snap) {
    const tKind = snap.transport.kind.toUpperCase();
    const tState = snap.transport.state;
    const tClass =
      tState === "connected" || tState === "test_mode"
        ? "pill-green"
        : tState === "reconnecting"
          ? "pill-amber"
          : "pill-red";
    pills.push(
      `<span class="pill ${tClass}">Transport: ${esc(tKind)} (${esc(tState)})</span>`,
    );

    if (snap.test_mode) {
      pills.push(`<span class="pill pill-pink">🧪 Virtual Test Mode</span>`);
    }

    if (client.isController()) {
      pills.push(`<span class="pill pill-sky">🎮 Active Controller: YOU</span>`);
    } else if (snap.controller) {
      pills.push(
        `<span class="pill pill-amber">🔒 Held by ${esc(snap.controller.client_name)}</span>
         <button id="btn-takeover" class="btn btn-sm btn-tangerine" type="button">Take Over</button>`,
      );
    } else {
      pills.push(
        `<span class="pill">Lease: Free</span>
         <button id="btn-claim" class="btn btn-sm btn-sky" type="button">Claim Control</button>`,
      );
    }
  }

  headerPillsEl.innerHTML = pills.join("");

  document.getElementById("btn-claim")?.addEventListener("click", () => {
    void client.claimControl(false).catch(() => undefined);
  });
  document.getElementById("btn-takeover")?.addEventListener("click", () => {
    void client.claimControl(true).catch(() => undefined);
  });
}

function renderBanners(): void {
  const list: string[] = [];
  const snap = client.snapshot;

  if (client.phase === "reconnecting") {
    list.push(`
      <div class="banner banner-warn">
        <span>🔄 WebSocket disconnected — reconnecting to Quest Hub Driver automatically...</span>
      </div>
    `);
  }

  if (client.lastError && !game.state.controlRevoked) {
    list.push(`
      <div class="banner banner-danger">
        <span>⚠️ ${esc(client.lastError)}</span>
      </div>
    `);
  }

  if (game.state.controlRevoked) {
    list.push(`
      <div class="banner banner-danger">
        <span>🚨 Active Controller lease was taken over! Game paused safely.</span>
        <button id="btn-reclaim" class="btn btn-sm btn-sunny" type="button">Take Control Back</button>
      </div>
    `);
  }

  if (game.state.statusError && !game.state.controlRevoked) {
    list.push(`
      <div class="banner banner-warn">
        <span>💬 ${esc(game.state.statusError)}</span>
      </div>
    `);
  }

  if (snap && snap.transport.state === "reconnecting") {
    list.push(`
      <div class="banner banner-warn">
        <span>📡 Driver hardware transport is reconnecting (attempt #${snap.transport.reconnect_attempt})...</span>
      </div>
    `);
  }

  if (snap && snap.devices.some((d) => !d.online)) {
    const offlineIds = snap.devices
      .filter((d) => !d.online)
      .map((d) => `#${d.box_id}`)
      .join(", ");
    list.push(`
      <div class="banner banner-info">
        <span>😴 Sleeping / offline boxes detected: ${esc(offlineIds)} — press their button to wake!</span>
      </div>
    `);
  }

  bannersEl.innerHTML = list.join("");
  document.getElementById("btn-reclaim")?.addEventListener("click", () => {
    void game.reclaimControlAndResume();
  });
}

function renderArena(): void {
  const st = game.state;
  const connected = client.isConnected();

  arenaEl.className = "comic-card arena";
  if (st.paused) arenaEl.classList.add("arena-paused");
  else if (st.phase === "go_active") arenaEl.classList.add("arena-go");
  else if (st.phase === "ready_wait") arenaEl.classList.add("arena-ready");

  const roundBadge =
    st.phase === "lobby"
      ? `Lobby • ${st.totalRounds === 5 ? "5-Round Party" : "Single Twist"}`
      : `Round ${st.roundIndex} / ${st.totalRounds}`;

  const modeButtons: Array<{ id: GameModeChoice; label: string }> = [
    { id: "party", label: "🎉 5-Round Party" },
    { id: "dont_blink", label: "👀 Don't Blink" },
    { id: "golden_snack", label: "🍩 Golden Snack" },
    { id: "balloon", label: "🎈 Pump Balloon" },
  ];

  const modeHtml =
    st.phase === "lobby"
      ? `<div class="mode-select">
          ${modeButtons
            .map(
              (m) => `
              <button class="mode-chip ${st.modeChoice === m.id ? "mode-chip-active" : ""}" data-mode="${m.id}" type="button">
                ${m.label}
              </button>`,
            )
            .join("")}
        </div>`
      : "";

  const progressHtml =
    st.twist === "golden_snack" && st.phase === "countdown"
      ? `<div class="progress-track" aria-label="Countdown">
           <div class="progress-fill" style="width: ${Math.round(st.countdownRatio * 100)}%"></div>
         </div>`
      : "";

  const controls: string[] = [];
  if (st.phase === "lobby") {
    controls.push(
      `<button id="btn-start" class="btn btn-lg btn-mint" type="button" ${connected ? "" : "disabled"}>🚀 START PARTY!</button>`,
    );
  } else if (st.phase === "round_result") {
    const nextLabel =
      st.roundIndex >= st.totalRounds ? "🏆 SHOW PODIUM" : "➡️ NEXT ROUND";
    controls.push(
      `<button id="btn-next" class="btn btn-lg btn-sunny" type="button">${nextLabel}</button>`,
      `<button id="btn-stop" class="btn btn-sm" type="button">🏠 Lobby + Standby</button>`,
    );
  } else if (st.phase === "match_over") {
    controls.push(
      `<button id="btn-play-again" class="btn btn-lg btn-mint" type="button">🔁 PLAY AGAIN</button>`,
      `<button id="btn-stop" class="btn btn-sm" type="button">🏠 Lobby + Standby</button>`,
    );
  } else {
    controls.push(
      st.paused
        ? `<button id="btn-resume" class="btn btn-lg btn-mint" type="button" ${st.controlRevoked ? "disabled" : ""}>▶️ RESUME</button>`
        : `<button id="btn-pause" class="btn btn-lg btn-sunny" type="button">⏸️ PAUSE</button>`,
      `<button id="btn-stop" class="btn btn-sm btn-danger" type="button">⏹️ End & Restore Standby</button>`,
    );
  }

  if (connected && st.phase === "lobby") {
    controls.push(
      `<button id="btn-standby" class="btn btn-sm" type="button">✨ Restore Standby</button>`,
    );
  }

  arenaEl.innerHTML = `
    <div class="arena-mascot">${renderMascotSvg(st.twist)}</div>
    <div class="arena-body">
      <div class="arena-top-meta">
        <span class="round-badge">${esc(roundBadge)}</span>
        <span class="twist-badge">${esc(twistLabel(st.twist))}</span>
      </div>
      <h2 class="callout-title">${esc(st.paused ? "⏸️ GAME PAUSED" : st.calloutText)}</h2>
      <p class="callout-sub">${esc(st.paused ? "Boxes are soft-locked in amber until resumed." : st.calloutSub)}</p>
      ${progressHtml}
      ${modeHtml}
      <div class="arena-controls">${controls.join("")}</div>
    </div>
  `;

  arenaEl.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = btn.dataset.mode as GameModeChoice;
      game.setModeChoice(m);
    });
  });

  document.getElementById("btn-start")?.addEventListener("click", () => {
    void game.startMatch();
  });
  document.getElementById("btn-next")?.addEventListener("click", () => {
    void game.nextRound();
  });
  document.getElementById("btn-play-again")?.addEventListener("click", () => {
    void game.startMatch();
  });
  document.getElementById("btn-pause")?.addEventListener("click", () => {
    void game.pause();
  });
  document.getElementById("btn-resume")?.addEventListener("click", () => {
    void game.resume();
  });
  document.getElementById("btn-stop")?.addEventListener("click", () => {
    void game.stopToLobby();
  });
  document.getElementById("btn-standby")?.addEventListener("click", () => {
    void client.send({ type: "restore_standby" }).catch(() => undefined);
  });
}

function renderPlayerCard(dev: DeviceState): string {
  const char = getCharacter(dev.box_id);
  const name = dev.name?.trim() || char.name;
  const score = game.state.scores[dev.box_id] ?? 0;
  const isWinner = game.state.winnerBoxId === dev.box_id;
  const isProbing = client.snapshot?.probing_box_id === dev.box_id;
  const isTestMode = Boolean(client.snapshot?.test_mode);
  const banner = game.state.playerBanners[dev.box_id];
  const showBanner = banner && banner.expiresAt > Date.now();
  const isBlackedOut =
    dev.color.r === 0 && dev.color.g === 0 && dev.color.b === 0;
  const ringCss = rgbToCss(dev.color);

  const cardClasses = ["comic-card", "player-card"];
  if (isWinner) cardClasses.push("player-card-winner");
  if (!dev.online) cardClasses.push("player-card-offline");
  if (showBanner && banner.shake) cardClasses.push("player-card-shake");

  const ringAnimClass =
    dev.animation === "pulse" ||
    dev.animation === "breathing" ||
    dev.animation === "circle" ||
    dev.animation === "chase_dual" ||
    dev.animation === "rainbow" ||
    dev.animation === "confetti" ||
    dev.animation === "strobe"
      ? `led-ring-${dev.animation === "breathing" ? "breathe" : dev.animation}`
      : "";

  const testButtons = isTestMode
    ? `
      <button class="btn btn-sm btn-mint" data-boop="${dev.box_id}" type="button">👆 BOOP!</button>
      <button class="btn btn-sm btn-pink" data-hold="${dev.box_id}" type="button">🎈 HOLD (1s)</button>
    `
    : "";

  const probeBtn =
    game.state.phase === "lobby"
      ? `<button class="btn btn-sm ${isProbing ? "btn-sunny" : ""}" data-probe="${dev.box_id}" type="button">
           ${isProbing ? "🔦 Probing..." : "🔍 Probe"}
         </button>`
      : "";

  return `
    <article class="${cardClasses.join(" ")}" style="background-color: ${isWinner ? "#FEF9C3" : char.softBg}">
      <div class="player-head">
        <span class="player-id-tag">BOX #${dev.box_id}</span>
        <span class="player-score">⭐ ${score}</span>
      </div>

      <div class="led-mirror-wrap">
        <div
          class="led-ring ${isBlackedOut ? "led-ring-off" : ringAnimClass}"
          style="--ring-color: ${ringCss};"
          title="LED: rgb(${dev.color.r},${dev.color.g},${dev.color.b}) • ${dev.animation}"
        >
          <span class="avatar-emoji" aria-hidden="true">${char.emoji}</span>
          ${dev.locked ? `<span class="lock-badge" title="Box locked">🔒</span>` : ""}
        </div>
      </div>

      <h3 class="player-name">${esc(name)}</h3>
      <div class="player-telemetry">
        ${esc(dev.animation)} • ${dev.online ? esc(dev.status) : "offline"}
      </div>

      ${
        showBanner
          ? `<div class="player-callout tone-${banner.tone}">${esc(banner.text)}</div>`
          : ""
      }

      <div class="player-actions">
        ${probeBtn}
        ${testButtons}
      </div>
    </article>
  `;
}

function renderPlayers(): void {
  const snap = client.snapshot;
  if (!client.isConnected() || !snap) {
    playersAreaEl.innerHTML = `
      <div class="comic-card empty-stage">
        <div style="font-size: 46px">🕹️</div>
        <h3 style="margin: 0">Ready to Connect to Quest Hub Driver!</h3>
        <p style="margin: 0; max-width: 560px; font-weight: 600; opacity: 0.8">
          Make sure <strong>Quest Hub Driver</strong> is running on <code>127.0.0.1:4777</code>, then click <strong>Connect</strong>.
          Works with physical ESP32 button boxes or hardware-free <strong>Virtual Test Mode</strong>!
        </p>
      </div>
    `;
    return;
  }

  if (snap.devices.length === 0) {
    playersAreaEl.innerHTML = `
      <div class="comic-card empty-stage">
        <div style="font-size: 46px">📡</div>
        <h3 style="margin: 0">Connected to Driver — Waiting for Button Boxes</h3>
        <p style="margin: 0; max-width: 580px; font-weight: 600; opacity: 0.8">
          Turn on your physical button boxes (connected via Receiver Hub) or toggle
          <strong>Virtual Test Mode</strong> inside the Quest Hub Driver window to spawn simulated boxes.
        </p>
      </div>
    `;
    return;
  }

  playersAreaEl.innerHTML = `
    <div class="players-grid">
      ${snap.devices.map(renderPlayerCard).join("")}
    </div>
  `;

  playersAreaEl
    .querySelectorAll<HTMLButtonElement>("[data-probe]")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        const boxId = Number(btn.dataset.probe);
        void game.toggleProbe(boxId);
      });
    });

  playersAreaEl
    .querySelectorAll<HTMLButtonElement>("[data-boop]")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        const boxId = Number(btn.dataset.boop);
        void emulateBoop(boxId);
      });
    });

  playersAreaEl
    .querySelectorAll<HTMLButtonElement>("[data-hold]")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        const boxId = Number(btn.dataset.hold);
        void emulateLongHold(boxId);
      });
    });
}

async function emulateBoop(boxId: number): Promise<void> {
  try {
    await client.send({ type: "emulate_event", box_id: boxId, event: "pressed" });
    setTimeout(() => {
      void client
        .send({ type: "emulate_event", box_id: boxId, event: "released" })
        .catch(() => undefined);
    }, 110);
  } catch {
    // Ignore errors in UI test trigger
  }
}

async function emulateLongHold(boxId: number): Promise<void> {
  const prev = holdTimers.get(boxId);
  if (prev) clearTimeout(prev);
  try {
    await client.send({ type: "emulate_event", box_id: boxId, event: "pressed" });
    const t = setTimeout(() => {
      holdTimers.delete(boxId);
      void client
        .send({ type: "emulate_event", box_id: boxId, event: "long_press" })
        .then(() =>
          client.send({
            type: "emulate_event",
            box_id: boxId,
            event: "released",
          }),
        )
        .catch(() => undefined);
    }, 1020);
    holdTimers.set(boxId, t);
  } catch {
    // Ignore errors in UI test trigger
  }
}

function renderSpy(): void {
  spyDrawerEl.classList.toggle("hidden", !spyOpen);
  if (!spyOpen) return;

  const snap = client.snapshot;
  const pingInfo =
    client.lastPingRttMs !== null
      ? `RTT ${client.lastPingRttMs} ms • server_ts_ms=${client.lastServerTsMs}`
      : "No ping yet";

  const leaseInfo = snap?.controller
    ? `${snap.controller.client_name} (${snap.controller.client_id})`
    : "unclaimed";

  const rows = client.traffic
    .map((entry) => {
      const time = new Date(entry.tsMs).toLocaleTimeString();
      return `
        <div class="spy-row ${entry.dir === "tx" ? "spy-row-tx" : ""}">
          <span class="spy-tag">[${time}] ${entry.dir.toUpperCase()} ${esc(entry.summary)}</span>
          <code>${esc(entry.json)}</code>
        </div>
      `;
    })
    .join("");

  spyDrawerEl.innerHTML = `
    <div class="spy-header">
      <div>
        <h3 class="spy-title">🕵️ Protocol Spy (Driver v${PROTOCOL_VERSION} WebSocket JSON)</h3>
        <div class="spy-meta">Lease: ${esc(leaseInfo)} • ${esc(pingInfo)}</div>
      </div>
      <div style="display:flex; gap:8px;">
        <button id="btn-ping" class="btn btn-sm btn-sky" type="button" ${client.isConnected() ? "" : "disabled"}>🏓 Ping Clock</button>
        <button id="btn-clear-spy" class="btn btn-sm" type="button">🧹 Clear</button>
      </div>
    </div>
    <div class="spy-log">
      ${rows || `<div class="spy-meta">No WebSocket frames captured yet.</div>`}
    </div>
  `;

  document.getElementById("btn-ping")?.addEventListener("click", () => {
    void client.ping().catch(() => undefined);
  });
  document.getElementById("btn-clear-spy")?.addEventListener("click", () => {
    client.clearTraffic();
  });
}

function renderAll(): void {
  renderHeader();
  renderBanners();
  renderArena();
  renderPlayers();
  renderSpy();
}

client.onStateChange = () => renderAll();
client.onServerEvent = (msg: ServerMessage) => {
  game.handleServerEvent(msg);
};
game.onViewChange = () => renderAll();

btnPinToggle.addEventListener("click", () => {
  pinVisible = !pinVisible;
  renderHeader();
});

btnMute.addEventListener("click", () => {
  sfx.muted = !sfx.muted;
  renderHeader();
});

btnSpy.addEventListener("click", () => {
  spyOpen = !spyOpen;
  renderSpy();
});

btnConnect.addEventListener("click", () => {
  sfx.unlock();
  if (client.phase !== "disconnected") {
    game.resetOnDisconnect();
    void client.disconnect(true);
    return;
  }

  const host = hostInput.value.trim() || "127.0.0.1";
  const port = Number(portInput.value) || 4777;
  void client
    .connect({
      host,
      port,
      clientName: "BoopBashDemo",
      token: pinInput.value,
    })
    .then(() => {
      if (client.health?.auth_required) {
        pinVisible = true;
      }
      renderAll();
    })
    .catch(() => {
      if (client.health?.auth_required) {
        pinVisible = true;
      }
      renderAll();
    });
});

// Auto-probe local driver on load to surface auth requirement if needed
void QuestClient.probeHealth("127.0.0.1", 4777)
  .then((h) => {
    if (h.auth_required) {
      pinVisible = true;
    }
    renderHeader();
  })
  .catch(() => undefined);

renderAll();

import { getCharacter, rgbToCss } from "./characters";
import { BoopBashGame, GameModeChoice, RoundTwist } from "./gameEngine";
import { DONUTS_PER_TURN } from "./gameTypes";
import { avgReactionMs, getTeamPersona } from "./goldenDonutHelpers";
import { renderMascotSvg } from "./mascots";
import {
  DeviceState,
  ServerMessage,
  TransportKind,
  TransportState,
} from "./protocol";
import { QuestClient } from "./questClient";
import { renderSpyDrawer, escHtml as esc } from "./spyDrawer";
import { CartoonSfx } from "./sfx";
import "./animations.css";
import "./styles.css";

const client = new QuestClient();
const sfx = new CartoonSfx();
const game = new BoopBashGame(client, sfx);

let spyOpen = false;
let pinVisible = false;
let adminCollapsed = false;
const holdTimers = new Map<number, ReturnType<typeof setTimeout>>();

const TRANSPORT_KIND_LABELS: Record<TransportKind, string> = {
  none: "нет",
  serial: "USB Serial",
  ble: "BLE",
  test_mode: "Тест",
};

const TRANSPORT_STATE_LABELS: Record<TransportState, string> = {
  disconnected: "отключён",
  connecting: "подключение",
  connected: "подключён",
  reconnecting: "переподключение",
  test_mode: "тестовый режим",
};

const root = document.getElementById("app")!;

root.innerHTML = `
  <div class="app-shell">
    <header id="topbar" class="comic-card topbar">
      <div class="topbar-row">
        <div class="brand">
          <div class="brand-badge" aria-hidden="true">🐸</div>
          <div>
            <h1 class="brand-title">БУП! БАШ</h1>
            <p class="brand-sub">Весёлая игра на реакцию</p>
          </div>
        </div>

        <div class="topbar-quick">
          <span id="mini-status" class="pill pill-red"></span>
          <button id="btn-mute" class="btn btn-sm" type="button">🔊 Звук</button>
          <button id="btn-admin-toggle" class="btn btn-sm btn-sky" type="button" aria-expanded="true">▲ Скрыть</button>
        </div>
      </div>

      <div id="admin-body" class="admin-body">
        <div class="conn-bar">
          <div class="field-chip">
            <label for="cfg-host">Хост</label>
            <input id="cfg-host" class="input-host" type="text" value="127.0.0.1" />
          </div>
          <div class="field-chip">
            <label for="cfg-port">Порт</label>
            <input id="cfg-port" class="input-port" type="number" value="4777" min="1" max="65535" />
          </div>
          <div id="pin-wrap" class="field-chip hidden">
            <label for="cfg-pin">PIN</label>
            <input id="cfg-pin" class="input-pin" type="password" placeholder="6 цифр" maxlength="12" />
          </div>
          <button id="btn-pin-toggle" class="btn btn-sm" type="button" title="Показать или скрыть LAN PIN">🔑 PIN</button>
          <button id="btn-connect" class="btn btn-mint" type="button">Подключить</button>
          <button id="btn-standby" class="btn btn-sm" type="button">✨ Сбросить кнопки</button>
          <button id="btn-spy" class="btn btn-sm btn-sunny" type="button">🕵️ Протокол</button>
        </div>

        <div id="header-pills" class="header-pills"></div>
      </div>
    </header>

    <div id="banners" class="banners-stack"></div>
    <section id="arena" class="comic-card arena"></section>
    <section id="players-area"></section>
    <section id="spy-drawer" class="spy-drawer hidden"></section>
  </div>
`;

const topbarEl = document.getElementById("topbar")!;
const adminBodyEl = document.getElementById("admin-body")!;
const miniStatusEl = document.getElementById("mini-status")!;
const btnAdminToggle = document.getElementById("btn-admin-toggle")!;
const hostInput = document.getElementById("cfg-host") as HTMLInputElement;
const portInput = document.getElementById("cfg-port") as HTMLInputElement;
const pinInput = document.getElementById("cfg-pin") as HTMLInputElement;
const pinWrap = document.getElementById("pin-wrap")!;
const btnPinToggle = document.getElementById("btn-pin-toggle")!;
const btnConnect = document.getElementById("btn-connect") as HTMLButtonElement;
const btnStandby = document.getElementById("btn-standby") as HTMLButtonElement;
const btnMute = document.getElementById("btn-mute")!;
const btnSpy = document.getElementById("btn-spy")!;
const headerPillsEl = document.getElementById("header-pills")!;
const bannersEl = document.getElementById("banners")!;
const arenaEl = document.getElementById("arena")!;
const playersAreaEl = document.getElementById("players-area")!;
const spyDrawerEl = document.getElementById("spy-drawer")!;

function twistLabel(twist: RoundTwist): string {
  switch (twist) {
    case "dont_blink":
      return "👀 Не моргай!";
    case "golden_snack":
      return "🍩 Золотой пончик!";
    case "balloon":
      return "🎈 Надуй шарик!";
  }
}

function renderHeader(): void {
  const connected = client.isConnected();
  const snap = client.snapshot;

  topbarEl.classList.toggle("topbar-collapsed", adminCollapsed);
  adminBodyEl.classList.toggle("hidden", adminCollapsed);
  btnAdminToggle.textContent = adminCollapsed ? "⚙️ Панель ▼" : "▲ Скрыть";
  btnAdminToggle.setAttribute("aria-expanded", String(!adminCollapsed));

  if (connected && snap) {
    const tState = snap.transport.state;
    const isOk = tState === "connected" || tState === "test_mode";
    miniStatusEl.className = `pill ${isOk ? "pill-green" : "pill-amber"}`;
    miniStatusEl.innerHTML = `<span class="status-dot ${isOk ? "dot-green" : "dot-amber"}"></span>${isOk ? `Готово (${snap.devices.length})` : esc(TRANSPORT_STATE_LABELS[tState])}`;
  } else if (client.phase === "connecting" || client.phase === "reconnecting") {
    miniStatusEl.className = "pill pill-amber";
    miniStatusEl.innerHTML = `<span class="status-dot dot-amber"></span>${client.phase === "connecting" ? "Подключение..." : "Переподключение..."}`;
  } else {
    miniStatusEl.className = "pill pill-red";
    miniStatusEl.innerHTML = `<span class="status-dot dot-red"></span>Отключено`;
  }

  btnConnect.textContent =
    client.phase === "connecting"
      ? "Подключение..."
      : client.phase === "reconnecting"
        ? "Переподключение..."
        : connected
          ? "Отключить"
          : "Подключить";
  btnConnect.className = `btn ${connected ? "btn-danger" : "btn-mint"}`;
  btnStandby.disabled = !connected;

  btnMute.textContent = sfx.muted ? "🔇 Без звука" : "🔊 Звук";
  pinWrap.classList.toggle("hidden", !pinVisible);

  const pills: string[] = [];

  if (!connected) {
    const phaseLabel =
      client.phase === "connecting"
        ? "подключение"
        : client.phase === "reconnecting"
          ? "переподключение"
          : "отключено";
    pills.push(`<span class="pill pill-red">WS: ${esc(phaseLabel)}</span>`);
  } else if (snap) {
    const tKind = TRANSPORT_KIND_LABELS[snap.transport.kind];
    const tState = TRANSPORT_STATE_LABELS[snap.transport.state];
    const tClass =
      snap.transport.state === "connected" ||
      snap.transport.state === "test_mode"
        ? "pill-green"
        : snap.transport.state === "reconnecting"
          ? "pill-amber"
          : "pill-red";
    pills.push(
      `<span class="pill ${tClass}">Транспорт: ${esc(tKind)} (${esc(tState)})</span>`,
    );

    if (snap.test_mode) {
      pills.push(`<span class="pill pill-pink">🧪 Тестовый режим</span>`);
    }

    if (client.isController()) {
      pills.push(`<span class="pill pill-sky">🎮 Управление: ТЫ</span>`);
    } else if (snap.controller) {
      pills.push(
        `<span class="pill pill-amber">🔒 Занято: ${esc(snap.controller.client_name)}</span>
         <button id="btn-takeover" class="btn btn-sm btn-tangerine" type="button">Перехватить</button>`,
      );
    } else {
      pills.push(
        `<span class="pill">Управление свободно</span>
         <button id="btn-claim" class="btn btn-sm btn-sky" type="button">Забрать управление</button>`,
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
        <span>🔄 Связь прервалась — переподключаемся...</span>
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
        <span>🚨 Управление перехвачено другим приложением! Игра на паузе.</span>
        <button id="btn-reclaim" class="btn btn-sm btn-sunny" type="button">Вернуть управление</button>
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
        <span>📡 Идёт переподключение к кнопкам (попытка #${snap.transport.reconnect_attempt})...</span>
      </div>
    `);
  }

  if (snap && snap.devices.some((d) => !d.online)) {
    const offlineNames = snap.devices
      .filter((d) => !d.online)
      .map((d) => game.displayName(d.box_id))
      .join(", ");
    list.push(`
      <div class="banner banner-info">
        <span>😴 Спят кнопки: ${esc(offlineNames)} — нажмите кнопку, чтобы разбудить!</span>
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
  const isDonut = st.modeChoice === "golden_snack";

  arenaEl.className = "comic-card arena";
  if (st.paused) arenaEl.classList.add("arena-paused");
  else if (st.phase === "go_active") arenaEl.classList.add("arena-go");
  else if (st.phase === "ready_wait" || st.phase === "team_ready") {
    arenaEl.classList.add("arena-ready");
  }

  const roundBadge =
    st.phase === "lobby"
      ? isDonut
        ? `Лобби • ${st.donutTeamCount} команды`
        : `Лобби • ${st.totalRounds} раундов`
      : isDonut
        ? `Команда ${st.roundIndex} из ${st.totalRounds}`
        : `Раунд ${st.roundIndex} из ${st.totalRounds}`;

  const modeButtons: Array<{ id: GameModeChoice; label: string }> = [
    { id: "dont_blink", label: "👀 Не моргай!" },
    { id: "golden_snack", label: "🍩 Золотой пончик!" },
    { id: "balloon", label: "🎈 Надуй шарик!" },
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

  const teamCountHtml =
    st.phase === "lobby" && isDonut
      ? `<div class="mode-select">
          ${[2, 3, 4]
            .map(
              (n) => `
              <button class="mode-chip ${st.donutTeamCount === n ? "mode-chip-active" : ""}" data-teams="${n}" type="button">
                👥 ${n} команды
              </button>`,
            )
            .join("")}
        </div>`
      : "";

  const progressHtml =
    st.twist === "golden_snack" && st.phase === "countdown"
      ? `<div class="progress-track" aria-label="Обратный отсчёт">
           <div class="progress-fill" style="width: ${Math.round(st.countdownRatio * 100)}%"></div>
         </div>`
      : "";

  const controls: string[] = [];
  if (st.phase === "lobby") {
    const startLabel = isDonut
      ? "🚀 НАЧАТЬ ТУРНИР!"
      : `🚀 СТАРТ (${st.totalRounds} РАУНДОВ)!`;
    controls.push(
      `<button id="btn-start" class="btn btn-lg btn-mint" type="button" ${connected ? "" : "disabled"}>${startLabel}</button>`,
    );
  } else if (st.phase === "team_ready") {
    controls.push(
      `<button id="btn-sprint" class="btn btn-lg btn-mint" type="button">▶️ ПОЕХАЛИ!</button>`,
      `<button id="btn-stop" class="btn btn-sm" type="button">🏠 В лобби</button>`,
    );
  } else if (st.phase === "round_result") {
    const isLast =
      st.twist === "golden_snack"
        ? st.activeTeamIndex + 1 >= st.teamScores.length
        : st.roundIndex >= st.totalRounds;
    const nextLabel = isLast
      ? "🏆 ПОКАЗАТЬ ИТОГИ"
      : st.twist === "golden_snack"
        ? "➡️ СЛЕДУЮЩАЯ КОМАНДА"
        : "➡️ СЛЕДУЮЩИЙ РАУНД";
    controls.push(
      `<button id="btn-next" class="btn btn-lg btn-sunny" type="button">${nextLabel}</button>`,
      `<button id="btn-stop" class="btn btn-sm" type="button">🏠 В лобби</button>`,
    );
  } else if (st.phase === "match_over") {
    controls.push(
      `<button id="btn-play-again" class="btn btn-lg btn-mint" type="button">🔁 ИГРАТЬ ЕЩЁ</button>`,
      `<button id="btn-stop" class="btn btn-sm" type="button">🏠 В лобби</button>`,
    );
  } else {
    controls.push(
      st.paused
        ? `<button id="btn-resume" class="btn btn-lg btn-mint" type="button" ${st.controlRevoked ? "disabled" : ""}>▶️ ПРОДОЛЖИТЬ</button>`
        : `<button id="btn-pause" class="btn btn-lg btn-sunny" type="button">⏸️ ПАУЗА</button>`,
      `<button id="btn-stop" class="btn btn-sm btn-danger" type="button">⏹️ Стоп</button>`,
    );
  }

  arenaEl.innerHTML = `
    <div class="arena-mascot">${renderMascotSvg(st.twist, st.phase, st.winnerBoxId, Object.keys(st.inflatingSinceMs).length)}</div>
    <div class="arena-body">
      <div class="arena-top-meta">
        <span class="round-badge">${esc(roundBadge)}</span>
        <span class="twist-badge">${esc(twistLabel(st.twist))}</span>
      </div>
      <h2 class="callout-title">${esc(st.paused ? "⏸️ ИГРА НА ПАУЗЕ" : st.calloutText)}</h2>
      <p class="callout-sub">${esc(st.paused ? "Игра приостановлена — жми «Продолжить»!" : st.calloutSub)}</p>
      ${progressHtml}
      ${modeHtml}
      ${teamCountHtml}
      <div class="arena-controls">${controls.join("")}</div>
    </div>
  `;

  arenaEl.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      game.setModeChoice(btn.dataset.mode as GameModeChoice);
    });
  });
  arenaEl.querySelectorAll<HTMLButtonElement>("[data-teams]").forEach((btn) => {
    btn.addEventListener("click", () => {
      game.setDonutTeamCount(Number(btn.dataset.teams));
    });
  });

  document.getElementById("btn-start")?.addEventListener("click", () => {
    void game.startMatch();
  });
  document.getElementById("btn-sprint")?.addEventListener("click", () => {
    void game.beginTeamSprint();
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
}

function ringAnimationClass(dev: DeviceState): string {
  if (
    dev.animation === "pulse" ||
    dev.animation === "breathing" ||
    dev.animation === "circle" ||
    dev.animation === "chase_dual" ||
    dev.animation === "rainbow" ||
    dev.animation === "confetti" ||
    dev.animation === "strobe"
  ) {
    return `led-ring-${dev.animation === "breathing" ? "breathe" : dev.animation}`;
  }
  return "";
}

function renderTeamScoreboard(): string {
  const st = game.state;
  if (
    st.twist !== "golden_snack" ||
    st.phase === "lobby" ||
    st.teamScores.length === 0
  ) {
    return "";
  }

  const pills = st.teamScores
    .map((entry, idx) => {
      const team = getTeamPersona(entry.teamId);
      const isActive =
        idx === st.activeTeamIndex && st.phase !== "match_over";
      const avg = avgReactionMs(entry.reactionSamplesMs);
      const avgText = avg !== null ? ` • ~${avg} мс` : "";
      return `
        <div class="team-pill ${isActive ? "team-pill-active" : ""}" style="background-color: ${team.softBg}">
          <span>${team.emoji} ${esc(team.name)}</span>
          <span>🍩 ${entry.caught}/${DONUTS_PER_TURN}${esc(avgText)}</span>
        </div>
      `;
    })
    .join("");

  return `<div class="team-scoreboard">${pills}</div>`;
}

function renderTargetCard(dev: DeviceState): string {
  const isTarget =
    game.state.phase === "go_active" && game.state.targetBoxId === dev.box_id;
  const isTestMode = Boolean(client.snapshot?.test_mode);
  const banner = game.state.playerBanners[dev.box_id];
  const showBanner = banner && banner.expiresAt > Date.now();
  const isBlackedOut =
    dev.color.r === 0 && dev.color.g === 0 && dev.color.b === 0;
  const ringCss = rgbToCss(dev.color);

  const cardClasses = ["comic-card", "player-card"];
  if (isTarget) cardClasses.push("target-card-active");
  if (!dev.online) cardClasses.push("player-card-offline");
  if (showBanner && banner.shake) cardClasses.push("player-card-shake");

  return `
    <article class="${cardClasses.join(" ")}" style="background-color: ${isTarget ? "#FEF08A" : "#FFFFFF"}">
      <div class="led-mirror-wrap">
        <div
          class="led-ring ${isBlackedOut ? "led-ring-off" : ringAnimationClass(dev)}"
          style="--ring-color: ${ringCss};"
        >
          <span class="avatar-emoji" aria-hidden="true">${isTarget ? "🍩" : "🎯"}</span>
          ${dev.locked ? `<span class="lock-badge" title="Кнопка заблокирована">🔒</span>` : ""}
        </div>
      </div>

      ${!dev.online ? `<span class="offline-pill">😴 Спит</span>` : ""}
      ${showBanner ? `<div class="player-callout tone-${banner.tone}">${esc(banner.text)}</div>` : ""}
      ${
        isTestMode
          ? `<div class="player-actions">
               <button class="btn btn-sm btn-mint" data-boop="${dev.box_id}" type="button">👆 НАЖАТЬ!</button>
             </div>`
          : ""
      }
    </article>
  `;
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

  const testButtons = isTestMode
    ? `
      <button class="btn btn-sm btn-mint" data-boop="${dev.box_id}" type="button">👆 БУП!</button>
      <button class="btn btn-sm btn-pink" data-hold="${dev.box_id}" type="button">🎈 ДЕРЖАТЬ (1с)</button>
    `
    : "";

  const probeBtn =
    game.state.phase === "lobby" && game.state.modeChoice !== "golden_snack"
      ? `<button class="btn btn-sm ${isProbing ? "btn-sunny" : ""}" data-probe="${dev.box_id}" type="button">
           ${isProbing ? "🔦 Светится..." : "🔍 Найти кнопку"}
         </button>`
      : "";

  return `
    <article class="${cardClasses.join(" ")}" style="background-color: ${isWinner ? "#FEF9C3" : char.softBg}">
      <div class="player-head">
        <span class="player-score">⭐ ${score}</span>
      </div>

      <div class="led-mirror-wrap">
        <div
          class="led-ring ${isBlackedOut ? "led-ring-off" : ringAnimationClass(dev)}"
          style="--ring-color: ${ringCss};"
        >
          <span class="avatar-emoji" aria-hidden="true">${char.emoji}</span>
          ${dev.locked ? `<span class="lock-badge" title="Кнопка заблокирована">🔒</span>` : ""}
        </div>
      </div>

      <h3 class="player-name">${esc(name)}</h3>
      ${!dev.online ? `<span class="offline-pill">😴 Спит</span>` : ""}
      ${showBanner ? `<div class="player-callout tone-${banner.tone}">${esc(banner.text)}</div>` : ""}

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
        <h3 style="margin: 0">Готово к подключению!</h3>
        <p style="margin: 0; max-width: 560px; font-weight: 600; opacity: 0.8">
          Откройте панель сверху и нажмите <strong>Подключить</strong>, чтобы начать игру.
        </p>
      </div>
    `;
    return;
  }

  if (snap.devices.length === 0) {
    playersAreaEl.innerHTML = `
      <div class="comic-card empty-stage">
        <div style="font-size: 46px">📡</div>
        <h3 style="margin: 0">Ожидание кнопок</h3>
        <p style="margin: 0; max-width: 580px; font-weight: 600; opacity: 0.8">
          Включите кнопки или активируйте тестовый режим в драйвере.
        </p>
      </div>
    `;
    return;
  }

  const isDonutRun =
    game.state.twist === "golden_snack" && game.state.phase !== "lobby";

  playersAreaEl.innerHTML = `
    ${renderTeamScoreboard()}
    <div class="players-grid">
      ${snap.devices.map(isDonutRun ? renderTargetCard : renderPlayerCard).join("")}
    </div>
  `;

  playersAreaEl
    .querySelectorAll<HTMLButtonElement>("[data-probe]")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        void game.toggleProbe(Number(btn.dataset.probe));
      });
    });

  playersAreaEl
    .querySelectorAll<HTMLButtonElement>("[data-boop]")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        void emulateBoop(Number(btn.dataset.boop));
      });
    });

  playersAreaEl
    .querySelectorAll<HTMLButtonElement>("[data-hold]")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        void emulateLongHold(Number(btn.dataset.hold));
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
  renderSpyDrawer(spyDrawerEl, client, spyOpen);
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

btnAdminToggle.addEventListener("click", () => {
  adminCollapsed = !adminCollapsed;
  renderHeader();
});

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

btnStandby.addEventListener("click", () => {
  void client.send({ type: "restore_standby" }).catch(() => undefined);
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

void QuestClient.probeHealth("127.0.0.1", 4777)
  .then((h) => {
    if (h.auth_required) {
      pinVisible = true;
    }
    renderHeader();
  })
  .catch(() => undefined);

renderAll();

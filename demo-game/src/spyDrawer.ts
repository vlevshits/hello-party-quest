import { PROTOCOL_VERSION } from "./protocol";
import { QuestClient } from "./questClient";

export function escHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderSpyDrawer(
  drawerEl: HTMLElement,
  client: QuestClient,
  spyOpen: boolean,
): void {
  drawerEl.classList.toggle("hidden", !spyOpen);
  if (!spyOpen) return;

  const snap = client.snapshot;
  const pingInfo =
    client.lastPingRttMs !== null
      ? `RTT ${client.lastPingRttMs} мс • server_ts_ms=${client.lastServerTsMs}`
      : "Пинг ещё не выполнялся";

  const leaseInfo = snap?.controller
    ? `${snap.controller.client_name} (${snap.controller.client_id})`
    : "свободно";

  const rows = client.traffic
    .map((entry) => {
      const time = new Date(entry.tsMs).toLocaleTimeString("ru-RU");
      return `
        <div class="spy-row ${entry.dir === "tx" ? "spy-row-tx" : ""}">
          <span class="spy-tag">[${time}] ${entry.dir.toUpperCase()} ${escHtml(entry.summary)}</span>
          <code>${escHtml(entry.json)}</code>
        </div>
      `;
    })
    .join("");

  drawerEl.innerHTML = `
    <div class="spy-header">
      <div>
        <h3 class="spy-title">🕵️ Инспектор протокола (Driver v${PROTOCOL_VERSION} WebSocket JSON)</h3>
        <div class="spy-meta">Управление: ${escHtml(leaseInfo)} • ${escHtml(pingInfo)}</div>
      </div>
      <div style="display:flex; gap:8px;">
        <button id="btn-ping" class="btn btn-sm btn-sky" type="button" ${client.isConnected() ? "" : "disabled"}>🏓 Пинг часов</button>
        <button id="btn-clear-spy" class="btn btn-sm" type="button">🧹 Очистить</button>
      </div>
    </div>
    <div class="spy-log">
      ${rows || `<div class="spy-meta">Кадров WebSocket пока нет.</div>`}
    </div>
  `;

  document.getElementById("btn-ping")?.addEventListener("click", () => {
    void client.ping().catch(() => undefined);
  });
  document.getElementById("btn-clear-spy")?.addEventListener("click", () => {
    client.clearTraffic();
  });
}

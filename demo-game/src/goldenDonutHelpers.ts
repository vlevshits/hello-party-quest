import {
  DONUT_COUNTDOWN_STEP_MS,
  DONUT_COUNTDOWN_TICKS,
  DONUT_TARGET_WINDOW_MS,
  DONUTS_PER_TURN,
  GameViewState,
  PlayerRoundBanner,
  TEAM_PRESETS,
  TeamPersona,
  TeamScoreEntry,
} from "./gameTypes";
import { QuestClient } from "./questClient";
import { PausableTimer } from "./roundTimer";
import { CartoonSfx } from "./sfx";

const DONUT_NEXT_GAP_MS = 320;

export function getTeamPersona(teamId: number): TeamPersona {
  return (
    TEAM_PRESETS.find((t) => t.id === teamId) ?? {
      id: teamId,
      name: `Команда ${teamId}`,
      emoji: "🚩",
      hex: "#38BDF8",
      softBg: "#E0F2FE",
    }
  );
}

export function avgReactionMs(samples: number[]): number | null {
  if (samples.length === 0) return null;
  const total = samples.reduce((acc, v) => acc + v, 0);
  return Math.round(total / samples.length);
}

export function rankTeamScores(entries: TeamScoreEntry[]): TeamScoreEntry[] {
  return [...entries].sort((a, b) => {
    if (b.caught !== a.caught) return b.caught - a.caught;
    const avgA = avgReactionMs(a.reactionSamplesMs) ?? Number.MAX_SAFE_INTEGER;
    const avgB = avgReactionMs(b.reactionSamplesMs) ?? Number.MAX_SAFE_INTEGER;
    return avgA - avgB;
  });
}

export function pickNextTargetBox(
  onlineIds: number[],
  previousBoxId: number | null,
): number {
  if (onlineIds.length <= 1) return onlineIds[0];
  const pool =
    previousBoxId !== null
      ? onlineIds.filter((id) => id !== previousBoxId)
      : onlineIds;
  const choices = pool.length > 0 ? pool : onlineIds;
  return choices[Math.floor(Math.random() * choices.length)];
}

export interface DonutHostContext {
  client: QuestClient;
  sfx: CartoonSfx;
  timer: PausableTimer;
  getState: () => GameViewState;
  patchState: (partial: Partial<GameViewState>) => void;
  getEpoch: () => number;
  bumpEpoch: () => number;
  onlineBoxIds: () => number[];
  setBanner: (
    boxId: number,
    text: string,
    tone: PlayerRoundBanner["tone"],
    shake?: boolean,
  ) => void;
  handleCommandFailure: (err: unknown) => void;
  stopToLobby: () => Promise<void>;
}

export class GoldenDonutRunner {
  private readonly host: DonutHostContext;
  private goTsMs: number | null = null;
  private lastDonutBoxId: number | null = null;
  private countdownStepIdx = 0;
  countdownActive = false;

  constructor(host: DonutHostContext) {
    this.host = host;
  }

  resetTurnFlags(): void {
    this.countdownActive = false;
    this.countdownStepIdx = 0;
    this.goTsMs = null;
    this.lastDonutBoxId = null;
  }

  async prepareTeamTurn(teamIdx: number): Promise<void> {
    this.host.timer.clear();
    const epoch = this.host.bumpEpoch();
    this.resetTurnFlags();

    const st = this.host.getState();
    const entry = st.teamScores[teamIdx];
    const team = getTeamPersona(entry?.teamId ?? teamIdx + 1);

    this.host.patchState({
      phase: "team_ready",
      twist: "golden_snack",
      activeTeamIndex: teamIdx,
      roundIndex: teamIdx + 1,
      totalRounds: st.teamScores.length,
      donutStep: 0,
      paused: false,
      controlRevoked: false,
      targetBoxId: null,
      winnerBoxId: null,
      winnerReactionMs: null,
      countdownRatio: 1,
      playerBanners: {},
      calloutText: `${team.emoji} Очередь: ${team.name}!`,
      calloutSub: `Вставай к кнопкам — поймай ${DONUTS_PER_TURN} золотых пончиков на скорость!`,
      statusError: null,
    });

    try {
      await this.host.client.send({ type: "lock_all" });
      if (epoch !== this.host.getEpoch()) return;
      this.host.sfx.ready();
    } catch (err) {
      this.host.handleCommandFailure(err);
    }
  }

  async beginTeamSprint(): Promise<void> {
    const st = this.host.getState();
    if (st.twist !== "golden_snack" || st.phase !== "team_ready") return;
    const online = this.host.onlineBoxIds();
    if (online.length === 0) {
      await this.host.stopToLobby();
      return;
    }

    const epoch = this.host.bumpEpoch();
    this.host.patchState({
      phase: "countdown",
      countdownRatio: 1,
      playerBanners: {},
      calloutText: "ПРИГОТОВЬТЕСЬ!",
      calloutSub: "Сейчас загорится золотой пончик!",
    });

    try {
      await this.host.client.send({ type: "unlock_all" });
      for (const boxId of online) {
        if (epoch !== this.host.getEpoch()) return;
        await this.host.client.send({
          type: "set_color",
          box_id: boxId,
          color: { r: 255, g: 190, b: 20 },
          animation: "progress",
        });
      }
      if (epoch !== this.host.getEpoch()) return;
      this.countdownActive = true;
      this.countdownStepIdx = 0;
      await this.runTick(epoch);
    } catch (err) {
      this.host.handleCommandFailure(err);
    }
  }

  async runTick(epoch: number): Promise<void> {
    const st = this.host.getState();
    if (
      epoch !== this.host.getEpoch() ||
      st.phase !== "countdown" ||
      !this.countdownActive ||
      st.paused
    ) {
      return;
    }

    if (this.countdownStepIdx >= DONUT_COUNTDOWN_TICKS.length) {
      this.countdownActive = false;
      await this.spawnNextDonut(epoch);
      return;
    }

    const param = DONUT_COUNTDOWN_TICKS[this.countdownStepIdx];
    this.countdownStepIdx += 1;
    this.host.sfx.tick();
    this.host.patchState({ countdownRatio: param / 255 });

    try {
      await this.host.client.send({ type: "set_param", param, box_id: null });
    } catch (err) {
      this.host.handleCommandFailure(err);
      return;
    }

    if (epoch !== this.host.getEpoch()) return;
    this.host.timer.schedule(DONUT_COUNTDOWN_STEP_MS, () => {
      void this.runTick(epoch);
    });
  }

  private async spawnNextDonut(epoch: number): Promise<void> {
    const st = this.host.getState();
    if (epoch !== this.host.getEpoch() || st.paused) return;
    const online = this.host.onlineBoxIds();
    if (online.length === 0) return;

    const nextStep = st.donutStep + 1;
    if (nextStep > DONUTS_PER_TURN) {
      await this.finishTeamTurn(epoch);
      return;
    }

    const targetBoxId = pickNextTargetBox(online, this.lastDonutBoxId);
    this.lastDonutBoxId = targetBoxId;

    try {
      const ack = await this.host.client.send({
        type: "solo_active",
        box_id: targetBoxId,
        color: { r: 255, g: 205, b: 0 },
        animation: "pulse",
      });
      if (epoch !== this.host.getEpoch()) return;
      this.goTsMs = ack.ts_ms;
      this.host.sfx.go();
      this.host.patchState({
        phase: "go_active",
        donutStep: nextStep,
        targetBoxId,
        countdownRatio: 1,
        calloutText: `🍩 Пончик ${nextStep} из ${DONUTS_PER_TURN}!`,
        calloutSub: "Жми золотую кнопку!",
      });

      this.host.timer.schedule(DONUT_TARGET_WINDOW_MS, () => {
        void this.handleDonutMissed(epoch, targetBoxId);
      });
    } catch (err) {
      this.host.handleCommandFailure(err);
    }
  }

  async handlePress(boxId: number, tsMs: number): Promise<void> {
    const st = this.host.getState();
    const epoch = this.host.getEpoch();
    if (st.phase !== "go_active" || st.targetBoxId === null) return;

    if (boxId !== st.targetBoxId) {
      this.host.setBanner(boxId, "🙈 Не сюда!", "warn", true);
      this.host.sfx.bonk();
      return;
    }

    this.host.timer.clear();
    const reactionMs =
      this.goTsMs !== null ? Math.max(0, tsMs - this.goTsMs) : 0;
    const idx = st.activeTeamIndex;
    const teamScores = st.teamScores.map((entry, i) =>
      i === idx
        ? {
            ...entry,
            caught: entry.caught + 1,
            reactionSamplesMs: [...entry.reactionSamplesMs, reactionMs],
          }
        : entry,
    );
    this.host.sfx.boop();
    this.host.setBanner(boxId, `🍩 +1! (${reactionMs} мс)`, "win");
    this.host.patchState({ teamScores, targetBoxId: null });

    try {
      await this.host.client.send({
        type: "flash",
        box_id: boxId,
        color: { r: 74, g: 222, b: 128 },
        duration_ms: 180,
        repeats: 1,
      });
    } catch {
      // Non-fatal flash error
    }
    if (epoch !== this.host.getEpoch()) return;

    const done = this.host.getState().donutStep >= DONUTS_PER_TURN;
    this.host.timer.schedule(DONUT_NEXT_GAP_MS, () => {
      if (done) void this.finishTeamTurn(epoch);
      else void this.spawnNextDonut(epoch);
    });
  }

  private async handleDonutMissed(
    epoch: number,
    missedBoxId: number,
  ): Promise<void> {
    const st = this.host.getState();
    if (
      epoch !== this.host.getEpoch() ||
      st.phase !== "go_active" ||
      st.targetBoxId !== missedBoxId
    ) {
      return;
    }
    this.host.timer.clear();
    this.host.sfx.bonk();
    this.host.setBanner(missedBoxId, "💨 Убежал!", "bonk", true);
    this.host.patchState({ targetBoxId: null });

    const done = this.host.getState().donutStep >= DONUTS_PER_TURN;
    this.host.timer.schedule(DONUT_NEXT_GAP_MS, () => {
      if (done) void this.finishTeamTurn(epoch);
      else void this.spawnNextDonut(epoch);
    });
  }

  private async finishTeamTurn(epoch: number): Promise<void> {
    if (epoch !== this.host.getEpoch()) return;
    this.host.timer.clear();
    const st = this.host.getState();
    const idx = st.activeTeamIndex;
    const entry = st.teamScores[idx];
    const team = getTeamPersona(entry?.teamId ?? idx + 1);
    const caught = entry?.caught ?? 0;
    const avg = entry ? avgReactionMs(entry.reactionSamplesMs) : null;

    this.host.sfx.fanfare();
    this.host.patchState({
      phase: "round_result",
      targetBoxId: null,
      calloutText: `${team.emoji} ${team.name}: ${caught} из ${DONUTS_PER_TURN} пончиков!`,
      calloutSub:
        avg !== null
          ? `Средняя реакция: ${avg} мс`
          : "В этот раз пончики оказались быстрее!",
    });

    try {
      await this.host.client.send({ type: "lock_all" });
    } catch {
      // Ignore secondary lock error
    }
  }
}

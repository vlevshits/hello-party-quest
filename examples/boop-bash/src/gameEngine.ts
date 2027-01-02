import { getCharacter } from "./characters";
import {
  BALLOON_TIMEOUT_MS,
  createInitialGameState,
  DONUTS_PER_TURN,
  GameModeChoice,
  GameViewState,
  PlayerRoundBanner,
  ROUNDS_PER_GAME,
  RoundTwist,
} from "./gameTypes";
import {
  avgReactionMs,
  getTeamPersona,
  GoldenDonutRunner,
  rankTeamScores,
} from "./goldenDonutHelpers";
import { ServerMessage } from "./protocol";
import { DriverError, QuestClient } from "./questClient";
import { PausableTimer } from "./roundTimer";
import { CartoonSfx } from "./sfx";

export type {
  GameModeChoice,
  GamePhase,
  GameViewState,
  PlayerRoundBanner,
  RoundTwist,
  TeamScoreEntry,
} from "./gameTypes";
export { DONUTS_PER_TURN, ROUNDS_PER_GAME, TEAM_PRESETS } from "./gameTypes";

export class BoopBashGame {
  private readonly client: QuestClient;
  private readonly sfx: CartoonSfx;

  private roundEpoch = 0;
  private goTsMs: number | null = null;
  private readonly timer = new PausableTimer();
  private readonly donutRunner: GoldenDonutRunner;

  state: GameViewState = createInitialGameState("dont_blink", 2);
  onViewChange?: () => void;

  constructor(client: QuestClient, sfx: CartoonSfx) {
    this.client = client;
    this.sfx = sfx;
    this.donutRunner = new GoldenDonutRunner({
      client: this.client,
      sfx: this.sfx,
      timer: this.timer,
      getState: () => this.state,
      patchState: (partial) => {
        this.state = { ...this.state, ...partial };
        this.emit();
      },
      getEpoch: () => this.roundEpoch,
      bumpEpoch: () => ++this.roundEpoch,
      onlineBoxIds: () => this.onlineBoxIds(),
      setBanner: (boxId, text, tone, shake) =>
        this.setBanner(boxId, text, tone, shake),
      handleCommandFailure: (err) => this.handleCommandFailure(err),
      stopToLobby: () => this.stopToLobby(),
    });
  }

  setModeChoice(mode: GameModeChoice): void {
    if (this.state.phase !== "lobby") return;
    this.state = createInitialGameState(mode, this.state.donutTeamCount);
    this.emit();
  }

  setDonutTeamCount(count: number): void {
    if (this.state.phase !== "lobby") return;
    const clamped = Math.min(4, Math.max(2, Math.round(count)));
    this.state = createInitialGameState(this.state.modeChoice, clamped);
    this.emit();
  }

  private onlineBoxIds(): number[] {
    const devices = this.client.snapshot?.devices ?? [];
    const online = devices.filter((d) => d.online).map((d) => d.box_id);
    return online.length > 0 ? online : devices.map((d) => d.box_id);
  }

  async startMatch(): Promise<void> {
    this.sfx.unlock();
    if (!this.client.isConnected()) {
      this.setStatusError("Сначала подключитесь к Quest Hub Driver.");
      return;
    }
    const online = this.onlineBoxIds();
    if (online.length === 0) {
      this.setStatusError(
        "Кнопки не найдены. Подключите физические кнопки или включите тестовый режим.",
      );
      return;
    }

    this.timer.clear();
    const isDonut = this.state.modeChoice === "golden_snack";
    const scores: Record<number, number> = {};
    for (const id of online) {
      scores[id] = 0;
    }

    const teamScores = isDonut
      ? Array.from({ length: this.state.donutTeamCount }, (_, idx) => ({
          teamId: idx + 1,
          caught: 0,
          reactionSamplesMs: [],
        }))
      : [];

    this.state = {
      ...createInitialGameState(
        this.state.modeChoice,
        this.state.donutTeamCount,
      ),
      scores,
      teamScores,
      controlRevoked: false,
      statusError: null,
    };

    try {
      await this.client.claimControl(false);
    } catch (err) {
      this.setStatusError(
        err instanceof Error ? err.message : "Не удалось захватить управление",
      );
      return;
    }

    if (isDonut) {
      await this.donutRunner.prepareTeamTurn(0);
    } else {
      await this.startRound(1);
    }
  }

  async beginTeamSprint(): Promise<void> {
    await this.donutRunner.beginTeamSprint();
  }

  async nextRound(): Promise<void> {
    if (this.state.phase !== "round_result") return;
    if (this.state.twist === "golden_snack") {
      const nextTeam = this.state.activeTeamIndex + 1;
      if (nextTeam >= this.state.teamScores.length) {
        this.finishMatch();
      } else {
        await this.donutRunner.prepareTeamTurn(nextTeam);
      }
      return;
    }

    if (this.state.roundIndex >= this.state.totalRounds) {
      this.finishMatch();
      return;
    }
    await this.startRound(this.state.roundIndex + 1);
  }

  private async startRound(roundIndex: number): Promise<void> {
    this.timer.clear();
    const epoch = ++this.roundEpoch;
    const twist: RoundTwist = this.state.modeChoice;
    this.goTsMs = null;

    this.state = {
      ...this.state,
      twist,
      roundIndex,
      totalRounds: ROUNDS_PER_GAME,
      paused: false,
      controlRevoked: false,
      falseStarted: [],
      inflatingSinceMs: {},
      targetBoxId: null,
      winnerBoxId: null,
      winnerReactionMs: null,
      countdownRatio: 1,
      playerBanners: {},
      statusError: null,
    };

    if (twist === "dont_blink") {
      await this.beginDontBlink(epoch);
    } else {
      await this.beginBalloon(epoch);
    }
  }

  private async beginDontBlink(epoch: number): Promise<void> {
    this.state = {
      ...this.state,
      phase: "ready_wait",
      calloutText: "НЕ МОРГАЙ...",
      calloutSub: "Жди ЗЕЛЁНЫЙ! Нажмёшь раньше — БОНК!",
    };
    this.emit();

    try {
      await this.client.send({ type: "stage_ready" });
      this.sfx.ready();
    } catch (err) {
      this.handleCommandFailure(err);
      return;
    }

    if (epoch !== this.roundEpoch) return;
    const delayMs = 1800 + Math.floor(Math.random() * 2000);
    this.timer.schedule(delayMs, () => {
      void this.triggerDontBlinkGo(epoch);
    });
  }

  private async triggerDontBlinkGo(epoch: number): Promise<void> {
    if (epoch !== this.roundEpoch || this.state.phase !== "ready_wait") return;
    try {
      const ack = await this.client.send({ type: "stage_go" });
      if (epoch !== this.roundEpoch) return;
      this.goTsMs = ack.ts_ms;
      this.state = {
        ...this.state,
        phase: "go_active",
        calloutText: "ЖМИ СЕЙЧАС!!",
        calloutSub: "Кто первый ударит по кнопке — тот победил!",
      };
      this.sfx.go();
      this.emit();
    } catch (err) {
      this.handleCommandFailure(err);
    }
  }

  private async beginBalloon(epoch: number): Promise<void> {
    this.state = {
      ...this.state,
      phase: "go_active",
      calloutText: "НАДУЙ ШАРИК! 🎈",
      calloutSub: "Нажми и ДЕРЖИ 1 секунду, пока не ЛОПНЕТ!",
    };
    this.emit();

    try {
      const ack = await this.client.send({
        type: "stage_go",
        color: { r: 255, g: 105, b: 180 },
      });
      if (epoch !== this.roundEpoch) return;
      this.goTsMs = ack.ts_ms;
      this.sfx.ready();
      this.timer.schedule(BALLOON_TIMEOUT_MS, () => {
        void this.handleRoundTimeout(
          epoch,
          "ШАРИК УЛЕТЕЛ! 🎈",
          "Нужно удерживать кнопку 1 полную секунду!",
        );
      });
    } catch (err) {
      this.handleCommandFailure(err);
    }
  }

  private async handleRoundTimeout(
    epoch: number,
    calloutText: string,
    calloutSub: string,
  ): Promise<void> {
    if (epoch !== this.roundEpoch || this.state.phase !== "go_active") return;
    this.timer.clear();
    this.sfx.bonk();
    this.state = {
      ...this.state,
      phase: "round_result",
      inflatingSinceMs: {},
      calloutText,
      calloutSub,
    };
    this.emit();
    try {
      await this.client.send({ type: "lock_all" });
    } catch {
      // Ignore secondary lock error
    }
  }

  handleServerEvent(msg: ServerMessage): void {
    if (msg.type === "control_revoked") {
      this.timer.pause();
      this.state = {
        ...this.state,
        paused: true,
        controlRevoked: true,
        statusError: `Управление перехватил клиент «${msg.new_controller.client_name}».`,
      };
      this.emit();
      return;
    }

    if (msg.type === "transport_changed") {
      if (
        msg.transport.state === "disconnected" ||
        msg.transport.state === "reconnecting"
      ) {
        this.timer.pause();
      }
      return;
    }

    if (this.state.paused || this.state.controlRevoked) return;

    switch (msg.type) {
      case "button_pressed":
        void this.onButtonPressed(msg.box_id, msg.ts_ms);
        break;
      case "button_locked_attempt":
        this.onLockedAttempt(msg.box_id);
        break;
      case "button_released":
        this.onButtonReleased(msg.box_id);
        break;
      case "button_long_press":
        void this.onButtonLongPress(msg.box_id, msg.ts_ms);
        break;
      default:
        break;
    }
  }

  private async onButtonPressed(boxId: number, tsMs: number): Promise<void> {
    const epoch = this.roundEpoch;

    if (this.state.twist === "dont_blink") {
      if (this.state.phase === "ready_wait") {
        if (this.state.falseStarted.includes(boxId)) return;
        const falseStarted = [...this.state.falseStarted, boxId];
        this.setBanner(boxId, "БОНК! РАНО!", "bonk", true);
        this.sfx.bonk();
        this.state = { ...this.state, falseStarted };
        this.emit();

        try {
          await this.client.send({
            type: "flash",
            box_id: boxId,
            color: { r: 255, g: 30, b: 30 },
            duration_ms: 220,
            repeats: 2,
          });
          await this.client.send({ type: "lock", box_id: boxId });
        } catch {
          // Ignore transient flash/lock error
        }

        const online = this.onlineBoxIds();
        if (
          epoch === this.roundEpoch &&
          online.length > 0 &&
          online.every((id) => falseStarted.includes(id))
        ) {
          this.timer.clear();
          this.state = {
            ...this.state,
            phase: "round_result",
            calloutText: "ВСЕ ПОСПЕШИЛИ! 💥",
            calloutSub: "Ждите зелёный сигнал в следующем раунде!",
          };
          this.emit();
        }
        return;
      }

      if (this.state.phase === "go_active") {
        if (this.state.falseStarted.includes(boxId)) return;
        await this.awardWinner(boxId, tsMs, epoch, true);
      }
      return;
    }

    if (this.state.twist === "golden_snack") {
      await this.donutRunner.handlePress(boxId, tsMs);
      return;
    }

    if (this.state.twist === "balloon" && this.state.phase === "go_active") {
      this.state = {
        ...this.state,
        inflatingSinceMs: {
          ...this.state.inflatingSinceMs,
          [boxId]: Date.now(),
        },
      };
      this.setBanner(boxId, "НАДУВАЮ... 🎈", "info");
      this.sfx.inflate();
      this.emit();
      try {
        await this.client.send({
          type: "set_color",
          box_id: boxId,
          color: { r: 255, g: 80, b: 200 },
          animation: "pulse",
        });
      } catch {
        // Non-fatal
      }
    }
  }

  private onLockedAttempt(boxId: number): void {
    if (
      this.state.phase === "lobby" ||
      this.state.phase === "team_ready" ||
      this.state.phase === "match_over"
    ) {
      return;
    }
    const text =
      this.state.twist === "golden_snack" && this.state.phase === "go_active"
        ? "🙈 Не сюда!"
        : "🔒 ЗАБЛОКИРОВАНО!";
    this.setBanner(boxId, text, "warn", true);
    this.sfx.boop();
    this.emit();
  }

  private onButtonReleased(boxId: number): void {
    if (
      this.state.twist === "balloon" &&
      this.state.phase === "go_active" &&
      this.state.inflatingSinceMs[boxId] !== undefined
    ) {
      const nextInflating = { ...this.state.inflatingSinceMs };
      delete nextInflating[boxId];
      this.state = { ...this.state, inflatingSinceMs: nextInflating };
      this.setBanner(boxId, "ПФФФ! ДЕРЖИ! 🎈", "bonk", true);
      this.sfx.bonk();
      this.emit();
      void this.client
        .send({
          type: "set_color",
          box_id: boxId,
          color: { r: 255, g: 105, b: 180 },
          animation: "circle",
        })
        .catch(() => undefined);
    }
  }

  private async onButtonLongPress(boxId: number, tsMs: number): Promise<void> {
    if (this.state.twist !== "balloon" || this.state.phase !== "go_active") {
      return;
    }
    const epoch = this.roundEpoch;
    this.timer.clear();
    const char = getCharacter(boxId);
    const prev = this.state.scores[boxId] ?? 0;
    const reactionMs =
      this.goTsMs !== null ? Math.max(0, tsMs - this.goTsMs) : null;

    this.state = {
      ...this.state,
      phase: "round_result",
      winnerBoxId: boxId,
      winnerReactionMs: reactionMs,
      inflatingSinceMs: {},
      scores: { ...this.state.scores, [boxId]: prev + 2 },
      calloutText: `💥 БАХ! ${char.emoji} ${this.displayName(boxId)} +2!`,
      calloutSub: "Удержал целую секунду и лопнул мега-шарик!",
    };
    this.setBanner(boxId, "💥 БАХ! +2!", "win");
    this.sfx.pop();
    this.sfx.fanfare();
    this.emit();

    await this.celebrateWinnerBox(boxId, epoch);
  }

  private async awardWinner(
    boxId: number,
    tsMs: number,
    epoch: number,
    allowLightningBonus: boolean,
  ): Promise<void> {
    if (epoch !== this.roundEpoch || this.state.phase !== "go_active") return;
    this.timer.clear();

    const reactionMs =
      this.goTsMs !== null ? Math.max(0, tsMs - this.goTsMs) : null;
    const isLightning =
      allowLightningBonus && reactionMs !== null && reactionMs <= 250;
    const pts = isLightning ? 3 : 2;
    const prev = this.state.scores[boxId] ?? 0;
    const char = getCharacter(boxId);
    const name = this.displayName(boxId);

    this.state = {
      ...this.state,
      phase: "round_result",
      winnerBoxId: boxId,
      winnerReactionMs: reactionMs,
      scores: { ...this.state.scores, [boxId]: prev + pts },
      calloutText: isLightning
        ? `⚡ МОЛНИЯ! ${char.emoji} ${name} +${pts}!`
        : `🏆 ${char.emoji} ${name} ПОБЕДИЛ (+${pts})!`,
      calloutSub:
        reactionMs !== null
          ? `Реакция: ${reactionMs} мс!`
          : "Самый быстрый буп за столом!",
    };
    this.setBanner(
      boxId,
      reactionMs !== null ? `⚡ ${reactionMs} мс (+${pts})` : `🏆 +${pts}!`,
      "win",
    );
    this.sfx.fanfare();
    this.emit();

    await this.celebrateWinnerBox(boxId, epoch);
  }

  private async celebrateWinnerBox(boxId: number, epoch: number): Promise<void> {
    const char = getCharacter(boxId);
    try {
      await this.client.send({
        type: "highlight_winner",
        box_id: boxId,
        color: char.rgb,
      });
      if (epoch !== this.roundEpoch) return;
      await this.client.send({
        type: "set_color",
        box_id: boxId,
        color: char.rgb,
        animation: "confetti",
      });
    } catch {
      // Non-fatal celebration failure
    }
  }

  displayName(boxId: number): string {
    const dev = this.client.snapshot?.devices.find((d) => d.box_id === boxId);
    return dev?.name?.trim() || getCharacter(boxId).name;
  }

  async pause(): Promise<void> {
    if (
      this.state.paused ||
      this.state.phase === "lobby" ||
      this.state.phase === "team_ready" ||
      this.state.phase === "match_over"
    ) {
      return;
    }
    this.timer.pause();
    this.state = { ...this.state, paused: true };
    this.emit();
    try {
      await this.client.send({ type: "pause_all" });
    } catch (err) {
      this.setStatusError(
        err instanceof Error ? err.message : "Не удалось поставить на паузу",
      );
    }
  }

  async resume(): Promise<void> {
    if (!this.state.paused || this.state.controlRevoked) return;
    try {
      await this.client.send({ type: "resume_all" });
      this.state = { ...this.state, paused: false, statusError: null };
      this.emit();
      this.resumeInternalTimers();
    } catch (err) {
      this.setStatusError(
        err instanceof Error ? err.message : "Не удалось продолжить игру",
      );
    }
  }

  async reclaimControlAndResume(): Promise<void> {
    try {
      await this.client.claimControl(true);
      this.state = { ...this.state, controlRevoked: false, statusError: null };
      if (this.state.paused) {
        await this.client.send({ type: "resume_all" });
        this.state = { ...this.state, paused: false };
        this.resumeInternalTimers();
      }
      this.emit();
    } catch (err) {
      this.setStatusError(
        err instanceof Error ? err.message : "Не удалось вернуть управление",
      );
    }
  }

  async toggleProbe(boxId: number): Promise<void> {
    if (!this.client.isConnected()) return;
    const currentlyProbing = this.client.snapshot?.probing_box_id ?? null;
    try {
      if (currentlyProbing === boxId) {
        await this.client.send({ type: "unprobe" });
      } else {
        await this.client.send({ type: "probe", box_id: boxId });
      }
    } catch (err) {
      this.setStatusError(
        err instanceof Error ? err.message : "Ошибка команды поиска кнопки",
      );
    }
  }

  finishMatch(): void {
    this.timer.clear();
    this.roundEpoch += 1;

    if (this.state.twist === "golden_snack") {
      const ranked = rankTeamScores(this.state.teamScores);
      const top = ranked[0];
      const winner = top ? getTeamPersona(top.teamId) : null;
      const avg = top ? avgReactionMs(top.reactionSamplesMs) : null;
      this.state = {
        ...this.state,
        phase: "match_over",
        targetBoxId: null,
        calloutText: winner
          ? `👑 ${winner.emoji} Команда «${winner.name}» — ЧЕМПИОН!`
          : "ТУРНИР ЗАВЕРШЁН!",
        calloutSub: top
          ? `Поймано ${top.caught} из ${DONUTS_PER_TURN}${avg !== null ? ` • среднее время ${avg} мс` : ""}`
          : "",
      };
      this.sfx.fanfare();
      this.emit();
      return;
    }

    const entries = Object.entries(this.state.scores).sort(
      (a, b) => b[1] - a[1],
    );
    const topId = entries.length > 0 ? Number(entries[0][0]) : null;
    const topScore = entries.length > 0 ? entries[0][1] : 0;
    const topChar = topId !== null ? getCharacter(topId) : null;

    this.state = {
      ...this.state,
      phase: "match_over",
      winnerBoxId: topId,
      calloutText: topChar
        ? `👑 ${topChar.emoji} ${this.displayName(topId!)} — ЧЕМПИОН!`
        : "ИГРА ЗАВЕРШЕНА!",
      calloutSub: `Победный счёт: ${topScore} очк.`,
    };
    this.sfx.fanfare();
    this.emit();
  }

  async stopToLobby(): Promise<void> {
    this.timer.clear();
    this.roundEpoch += 1;
    this.donutRunner.resetTurnFlags();
    this.state = {
      ...createInitialGameState(
        this.state.modeChoice,
        this.state.donutTeamCount,
      ),
      scores: this.state.scores,
    };
    this.emit();

    if (this.client.isConnected()) {
      try {
        await this.client.send({ type: "restore_standby" });
      } catch {
        // Ignore if transport disconnected
      }
    }
  }

  resetOnDisconnect(): void {
    this.timer.clear();
    this.roundEpoch += 1;
    this.donutRunner.resetTurnFlags();
    this.state = createInitialGameState(
      this.state.modeChoice,
      this.state.donutTeamCount,
    );
    this.emit();
  }

  private resumeInternalTimers(): void {
    if (
      !this.timer.resume() &&
      this.state.twist === "golden_snack" &&
      this.state.phase === "countdown" &&
      this.donutRunner.countdownActive
    ) {
      void this.donutRunner.runTick(this.roundEpoch);
    }
  }

  private setBanner(
    boxId: number,
    text: string,
    tone: PlayerRoundBanner["tone"],
    shake = false,
  ): void {
    this.state = {
      ...this.state,
      playerBanners: {
        ...this.state.playerBanners,
        [boxId]: { text, tone, shake, expiresAt: Date.now() + 2600 },
      },
    };
  }

  private handleCommandFailure(err: unknown): void {
    const msg = err instanceof Error ? err.message : "Ошибка команды";
    const isHeldByAnother =
      (err instanceof DriverError && err.code === "control_held_by_another") ||
      msg.includes("control_held_by_another");

    if (isHeldByAnother) {
      this.timer.pause();
      this.state = {
        ...this.state,
        paused: true,
        controlRevoked: true,
        statusError: msg,
      };
    } else {
      this.setStatusError(msg);
    }
    this.emit();
  }

  private setStatusError(msg: string): void {
    this.state = { ...this.state, statusError: msg };
    this.emit();
  }

  private emit(): void {
    this.onViewChange?.();
  }
}

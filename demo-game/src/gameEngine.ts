import { getCharacter } from "./characters";
import {
  createInitialGameState,
  GameModeChoice,
  GameViewState,
  PARTY_SEQUENCE,
  PlayerRoundBanner,
  RoundTwist,
} from "./gameTypes";
import { ServerMessage } from "./protocol";
import { QuestClient } from "./questClient";
import { PausableTimer } from "./roundTimer";
import { CartoonSfx } from "./sfx";

export type { GameModeChoice, GamePhase, GameViewState, PlayerRoundBanner, RoundTwist } from "./gameTypes";

const COUNTDOWN_TICKS = [255, 219, 182, 146, 109, 73, 36, 0] as const;
const COUNTDOWN_STEP_MS = 220;
const GOLDEN_SNACK_WINDOW_MS = 3500;
const BALLOON_TIMEOUT_MS = 10000;

export class BoopBashGame {
  private readonly client: QuestClient;
  private readonly sfx: CartoonSfx;

  private roundEpoch = 0;
  private goTsMs: number | null = null;
  private readonly timer = new PausableTimer();

  private countdownStepIdx = 0;
  private countdownActive = false;

  state: GameViewState = createInitialGameState("party");
  onViewChange?: () => void;

  constructor(client: QuestClient, sfx: CartoonSfx) {
    this.client = client;
    this.sfx = sfx;
  }

  setModeChoice(mode: GameModeChoice): void {
    if (this.state.phase !== "lobby") return;
    this.state = {
      ...this.state,
      modeChoice: mode,
      twist: mode === "party" ? PARTY_SEQUENCE[0] : mode,
      totalRounds: mode === "party" ? PARTY_SEQUENCE.length : 1,
    };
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
      this.setStatusError("Connect to Quest Hub Driver first.");
      return;
    }
    const online = this.onlineBoxIds();
    if (online.length === 0) {
      this.setStatusError(
        "No button boxes found. Pair physical boxes or enable Test Mode in the Driver.",
      );
      return;
    }

    this.timer.clear();
    const scores: Record<number, number> = {};
    for (const id of online) {
      scores[id] = 0;
    }

    this.state = {
      ...createInitialGameState(this.state.modeChoice),
      scores,
      controlRevoked: false,
      statusError: null,
    };

    try {
      await this.client.claimControl(false);
    } catch (err) {
      this.setStatusError(
        err instanceof Error ? err.message : "Could not claim controller lease",
      );
      return;
    }

    await this.startRound(1);
  }

  async nextRound(): Promise<void> {
    if (this.state.phase !== "round_result") return;
    if (this.state.roundIndex >= this.state.totalRounds) {
      this.finishMatch();
      return;
    }
    await this.startRound(this.state.roundIndex + 1);
  }

  private async startRound(roundIndex: number): Promise<void> {
    this.timer.clear();
    const epoch = ++this.roundEpoch;
    const twist: RoundTwist =
      this.state.modeChoice === "party"
        ? PARTY_SEQUENCE[(roundIndex - 1) % PARTY_SEQUENCE.length]
        : this.state.modeChoice;

    this.goTsMs = null;
    this.countdownActive = false;
    this.countdownStepIdx = 0;

    this.state = {
      ...this.state,
      twist,
      roundIndex,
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
    } else if (twist === "golden_snack") {
      await this.beginGoldenSnack(epoch);
    } else {
      await this.beginBalloon(epoch);
    }
  }

  private async beginDontBlink(epoch: number): Promise<void> {
    this.state = {
      ...this.state,
      phase: "ready_wait",
      calloutText: "EYES ON THE PRIZE...",
      calloutSub: "Wait for GREEN! Early press = BONK!",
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
        calloutText: "BOOP NOW!!",
        calloutSub: "First player to slam their button wins!",
      };
      this.sfx.go();
      this.emit();
    } catch (err) {
      this.handleCommandFailure(err);
    }
  }

  private async beginGoldenSnack(epoch: number): Promise<void> {
    const online = this.onlineBoxIds();
    if (online.length === 0) {
      await this.stopToLobby();
      return;
    }

    this.state = {
      ...this.state,
      phase: "countdown",
      countdownRatio: 1,
      calloutText: "SNACK INCOMING!",
      calloutSub: "Watch your ring... one box lights up GOLD!",
    };
    this.emit();

    try {
      // Unlock all and display transient progress meters on active online boxes
      await this.client.send({ type: "unlock_all" });
      for (const boxId of online) {
        if (epoch !== this.roundEpoch) return;
        await this.client.send({
          type: "set_color",
          box_id: boxId,
          color: { r: 255, g: 190, b: 20 },
          animation: "progress",
        });
      }
      if (epoch !== this.roundEpoch) return;
      this.countdownActive = true;
      this.countdownStepIdx = 0;
      await this.runGoldenSnackTick(epoch);
    } catch (err) {
      this.handleCommandFailure(err);
    }
  }

  private async runGoldenSnackTick(epoch: number): Promise<void> {
    if (
      epoch !== this.roundEpoch ||
      this.state.phase !== "countdown" ||
      !this.countdownActive ||
      this.state.paused
    ) {
      return;
    }

    if (this.countdownStepIdx >= COUNTDOWN_TICKS.length) {
      this.countdownActive = false;
      await this.activateGoldenTarget(epoch);
      return;
    }

    const param = COUNTDOWN_TICKS[this.countdownStepIdx];
    this.countdownStepIdx += 1;
    this.state = {
      ...this.state,
      countdownRatio: param / 255,
    };
    this.sfx.tick();
    this.emit();

    try {
      await this.client.send({ type: "set_param", param, box_id: null });
    } catch (err) {
      this.handleCommandFailure(err);
      return;
    }

    if (epoch !== this.roundEpoch) return;
    this.timer.schedule(COUNTDOWN_STEP_MS, () => {
      void this.runGoldenSnackTick(epoch);
    });
  }

  private async activateGoldenTarget(epoch: number): Promise<void> {
    if (epoch !== this.roundEpoch) return;
    const online = this.onlineBoxIds();
    if (online.length === 0) return;

    const targetBoxId = online[Math.floor(Math.random() * online.length)];
    try {
      const ack = await this.client.send({
        type: "solo_active",
        box_id: targetBoxId,
        color: { r: 255, g: 205, b: 0 },
        animation: "pulse",
      });
      if (epoch !== this.roundEpoch) return;
      this.goTsMs = ack.ts_ms;
      const char = getCharacter(targetBoxId);
      this.state = {
        ...this.state,
        phase: "go_active",
        targetBoxId,
        countdownRatio: 1,
        calloutText: `${char.emoji} GRAB THE GOLDEN SNACK!`,
        calloutSub: `Box #${targetBoxId} is glowing GOLD — boop it fast!`,
      };
      this.sfx.go();
      this.emit();

      this.timer.schedule(GOLDEN_SNACK_WINDOW_MS, () => {
        void this.handleRoundTimeout(
          epoch,
          "SNACK ESCAPED! 💨",
          "Nobody grabbed the golden donut in time!",
        );
      });
    } catch (err) {
      this.handleCommandFailure(err);
    }
  }

  private async beginBalloon(epoch: number): Promise<void> {
    this.state = {
      ...this.state,
      phase: "go_active",
      calloutText: "PUMP THE BALLOON! 🎈",
      calloutSub: "Press & HOLD for 1 second until it POPS!",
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
          "BALLOON FLOATED AWAY! 🎈",
          "Hold for 1 full second to pop it!",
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
      // Ignore secondary lock error on timeout
    }
  }

  handleServerEvent(msg: ServerMessage): void {
    if (msg.type === "control_revoked") {
      this.timer.pause();
      this.state = {
        ...this.state,
        paused: true,
        controlRevoked: true,
        statusError: `Control taken over by "${msg.new_controller.client_name}".`,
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
        this.setBanner(boxId, "BONK! TOO EARLY!", "bonk", true);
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
            calloutText: "EVERYONE BONKED! 💥",
            calloutSub: "Wait for GREEN next time!",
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

    if (
      this.state.twist === "golden_snack" &&
      this.state.phase === "go_active"
    ) {
      if (boxId === this.state.targetBoxId) {
        await this.awardWinner(boxId, tsMs, epoch, false);
      } else {
        this.setBanner(boxId, "WRONG BOX! 🙈", "warn", true);
        this.sfx.bonk();
        this.emit();
      }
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
      this.setBanner(boxId, "PUMPING... 🎈", "info");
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
    if (this.state.phase === "lobby" || this.state.phase === "match_over") {
      return;
    }
    const text =
      this.state.twist === "golden_snack" && this.state.phase === "go_active"
        ? "WRONG BOX! 🙈"
        : "🔒 LOCKED!";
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
      this.setBanner(boxId, "PFFFT! HOLD IT! 🎈", "bonk", true);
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
      calloutText: `💥 POP! ${char.emoji} ${this.displayName(boxId)} +2!`,
      calloutSub: "Held 1 full second to burst the mega balloon!",
    };
    this.setBanner(boxId, "💥 POP! +2!", "win");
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

    this.state = {
      ...this.state,
      phase: "round_result",
      winnerBoxId: boxId,
      winnerReactionMs: reactionMs,
      scores: { ...this.state.scores, [boxId]: prev + pts },
      calloutText: isLightning
        ? `⚡ LIGHTNING! +${pts} PTS!`
        : `🏆 ${char.emoji} ${this.displayName(boxId)} WINS +${pts}!`,
      calloutSub:
        reactionMs !== null
          ? `Host-clock reaction: ${reactionMs} ms`
          : "Fastest boop on the table!",
    };
    this.setBanner(
      boxId,
      reactionMs !== null ? `⚡ ${reactionMs} ms (+${pts})` : `🏆 +${pts}!`,
      "win",
    );
    this.sfx.fanfare();
    this.emit();

    await this.celebrateWinnerBox(boxId, epoch);
  }

  private async celebrateWinnerBox(
    boxId: number,
    epoch: number,
  ): Promise<void> {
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

  private displayName(boxId: number): string {
    const dev = this.client.snapshot?.devices.find((d) => d.box_id === boxId);
    return dev?.name?.trim() || getCharacter(boxId).name;
  }

  async pause(): Promise<void> {
    if (
      this.state.paused ||
      this.state.phase === "lobby" ||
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
        err instanceof Error ? err.message : "Failed to pause boxes",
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
        err instanceof Error ? err.message : "Failed to resume boxes",
      );
    }
  }

  async reclaimControlAndResume(): Promise<void> {
    try {
      await this.client.claimControl(true);
      this.state = {
        ...this.state,
        controlRevoked: false,
        statusError: null,
      };
      if (this.state.paused) {
        await this.client.send({ type: "resume_all" });
        this.state = { ...this.state, paused: false };
        this.resumeInternalTimers();
      }
      this.emit();
    } catch (err) {
      this.setStatusError(
        err instanceof Error ? err.message : "Failed to reclaim control",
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
        err instanceof Error ? err.message : "Probe command failed",
      );
    }
  }

  finishMatch(): void {
    this.timer.clear();
    this.roundEpoch += 1;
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
        ? `👑 ${topChar.emoji} ${this.displayName(topId!)} IS CHAMPION!`
        : "PARTY COMPLETE!",
      calloutSub: `Winning score: ${topScore} pts`,
    };
    this.sfx.fanfare();
    this.emit();
  }

  async stopToLobby(): Promise<void> {
    this.timer.clear();
    this.roundEpoch += 1;
    this.countdownActive = false;
    this.state = {
      ...createInitialGameState(this.state.modeChoice),
      scores: this.state.scores,
    };
    this.emit();

    if (this.client.isConnected()) {
      try {
        await this.client.send({ type: "restore_standby" });
      } catch {
        // Ignore if transport already disconnected
      }
    }
  }

  resetOnDisconnect(): void {
    this.timer.clear();
    this.roundEpoch += 1;
    this.countdownActive = false;
    this.state = createInitialGameState(this.state.modeChoice);
    this.emit();
  }

  private resumeInternalTimers(): void {
    if (
      !this.timer.resume() &&
      this.state.twist === "golden_snack" &&
      this.state.phase === "countdown" &&
      this.countdownActive
    ) {
      void this.runGoldenSnackTick(this.roundEpoch);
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
        [boxId]: {
          text,
          tone,
          shake,
          expiresAt: Date.now() + 2600,
        },
      },
    };
  }

  private handleCommandFailure(err: unknown): void {
    const msg = err instanceof Error ? err.message : "Driver command failed";
    if (msg.includes("control_held_by_another")) {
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

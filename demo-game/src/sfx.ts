/**
 * Synthesized Saturday-morning cartoon sound effects via Web Audio API.
 * Zero external audio assets required.
 */
export class CartoonSfx {
  private ctx: AudioContext | null = null;
  muted = false;

  unlock(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = "triangle",
    gainLevel = 0.16,
    delaySec = 0,
  ): void {
    if (this.muted) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(30, freqEnd),
      now + durationSec,
    );

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  ready(): void {
    this.tone(330, 392, 0.12, "triangle", 0.14, 0);
    this.tone(392, 440, 0.14, "triangle", 0.14, 0.13);
  }

  go(): void {
    this.tone(523.25, 1046.5, 0.2, "square", 0.13, 0);
    this.tone(783.99, 1174.66, 0.18, "triangle", 0.14, 0.06);
  }

  boop(): void {
    this.tone(420, 760, 0.1, "sine", 0.18, 0);
  }

  bonk(): void {
    this.tone(240, 95, 0.22, "sawtooth", 0.14, 0);
    this.tone(180, 75, 0.22, "square", 0.09, 0.05);
  }

  tick(): void {
    this.tone(660, 520, 0.05, "sine", 0.09, 0);
  }

  inflate(): void {
    this.tone(240, 520, 0.28, "sine", 0.14, 0);
  }

  pop(): void {
    this.tone(900, 120, 0.12, "square", 0.2, 0);
    this.tone(620, 1600, 0.1, "triangle", 0.16, 0.04);
  }

  fanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, n * 1.02, 0.16, "triangle", 0.15, idx * 0.085);
    });
  }
}

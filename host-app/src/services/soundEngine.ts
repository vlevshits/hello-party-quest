import { SoundEffectType, SoundPackId } from "../types/enums";
import { SoundSettingsState } from "../types/sound";
import { loadCustomSoundFiles, saveCustomSoundFile, deleteCustomSoundFile } from "./customSoundStorage";

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private currentPresetId: SoundPackId = SoundPackId.TvQuiz;
  private masterVolume = 0.8;
  private isMuted = false;
  private customFiles: Partial<Record<SoundEffectType, string>> = {};
  private audioBufferCache: Map<string, AudioBuffer> = new Map();

  private listeners: Set<() => void> = new Set();

  constructor() {
    this.initFromStorage();
    this.setupUnlockListeners();
  }

  private initFromStorage() {
    if (typeof window === "undefined") return;

    try {
      const savedPreset = localStorage.getItem("quest_hub_sound_preset") as SoundPackId;
      if (savedPreset && Object.values(SoundPackId).includes(savedPreset)) {
        this.currentPresetId = savedPreset;
      }

      const savedVol = localStorage.getItem("quest_hub_sound_master_volume");
      if (savedVol !== null) {
        const parsed = parseFloat(savedVol);
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) {
          this.masterVolume = parsed;
        }
      }

      const savedMute = localStorage.getItem("quest_hub_sound_is_muted");
      if (savedMute !== null) {
        this.isMuted = savedMute === "true";
      }
    } catch (e) {
      console.error("Failed to load sound settings from localStorage:", e);
    }

    // Load custom sound files from IndexedDB asynchronously
    loadCustomSoundFiles()
      .then((files) => {
        this.customFiles = files;
        this.notifyListeners();
      })
      .catch(console.error);
  }

  private setupUnlockListeners() {
    if (typeof window === "undefined") return;

    const unlock = () => {
      this.ensureContext();
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(console.error);
      }
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
    };

    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    window.addEventListener("touchstart", unlock, { once: true });
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.updateMasterGain();
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(console.error);
    }

    return this.ctx;
  }

  private updateMasterGain() {
    if (!this.masterGain || !this.ctx) return;
    const effectiveGain = this.isMuted ? 0 : this.masterVolume;
    this.masterGain.gain.setValueAtTime(effectiveGain, this.ctx.currentTime);
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners() {
    this.listeners.forEach((fn) => fn());
  }

  public getSettings(): SoundSettingsState {
    return {
      currentPresetId: this.currentPresetId,
      masterVolume: this.masterVolume,
      isMuted: this.isMuted,
      customFiles: { ...this.customFiles },
    };
  }

  public setMasterVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.masterVolume = clamped;
    localStorage.setItem("quest_hub_sound_master_volume", clamped.toString());
    this.updateMasterGain();
    this.notifyListeners();
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    localStorage.setItem("quest_hub_sound_is_muted", muted ? "true" : "false");
    this.updateMasterGain();
    this.notifyListeners();
  }

  public toggleMute() {
    this.setMuted(!this.isMuted);
  }

  public setPreset(presetId: SoundPackId) {
    this.currentPresetId = presetId;
    localStorage.setItem("quest_hub_sound_preset", presetId);
    this.notifyListeners();
  }

  public async setCustomFile(type: SoundEffectType, dataUri: string) {
    this.customFiles[type] = dataUri;
    this.audioBufferCache.delete(type);
    await saveCustomSoundFile(type, dataUri);
    this.notifyListeners();
  }

  public async removeCustomFile(type: SoundEffectType) {
    delete this.customFiles[type];
    this.audioBufferCache.delete(type);
    await deleteCustomSoundFile(type);
    this.notifyListeners();
  }

  public async resetToDefaults() {
    this.currentPresetId = SoundPackId.TvQuiz;
    this.masterVolume = 0.8;
    this.isMuted = false;
    this.customFiles = {};
    this.audioBufferCache.clear();

    localStorage.setItem("quest_hub_sound_preset", SoundPackId.TvQuiz);
    localStorage.setItem("quest_hub_sound_master_volume", "0.8");
    localStorage.setItem("quest_hub_sound_is_muted", "false");

    for (const type of Object.values(SoundEffectType)) {
      await deleteCustomSoundFile(type);
    }

    this.updateMasterGain();
    this.notifyListeners();
  }

  /**
   * Main playback method. Plays sound effect with low latency (< 15ms).
   */
  public async playSfx(type: SoundEffectType, customUrlOverride?: string) {
    if (this.isMuted || this.masterVolume <= 0) return;

    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return;

      const customDataUri = customUrlOverride || (this.currentPresetId === SoundPackId.Custom ? this.customFiles[type] : undefined);

      if (customDataUri) {
        const playedCustom = await this.playCustomAudioBuffer(customDataUri, this.masterGain);
        if (playedCustom) return;
      }

      // Procedural synthesizer based on current preset (or fallback if custom file failed)
      this.synthesizeSfx(type, this.currentPresetId === SoundPackId.Custom ? SoundPackId.TvQuiz : this.currentPresetId, this.masterGain);
    } catch (e) {
      console.warn(`Failed to play sound effect ${type}:`, e);
    }
  }

  /**
   * Preview playback method for Settings Modal. Bypasses global mute if previewing specifically.
   */
  public async previewSfx(type: SoundEffectType, customUrlOverride?: string) {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const previewGain = ctx.createGain();
      const previewVolume = this.isMuted ? 0.7 : Math.max(0.4, this.masterVolume);
      previewGain.gain.setValueAtTime(previewVolume, ctx.currentTime);
      previewGain.connect(ctx.destination);

      const customDataUri = customUrlOverride || (this.currentPresetId === SoundPackId.Custom ? this.customFiles[type] : undefined);

      if (customDataUri) {
        const playedCustom = await this.playCustomAudioBuffer(customDataUri, previewGain);
        if (playedCustom) return;
      }

      this.synthesizeSfx(type, this.currentPresetId === SoundPackId.Custom ? SoundPackId.TvQuiz : this.currentPresetId, previewGain);
    } catch (e) {
      console.warn(`Preview error for ${type}:`, e);
    }
  }

  /**
   * Plays a custom audio buffer decoded from Data URI or Blob URL
   */
  private async playCustomAudioBuffer(dataUri: string, targetGain: GainNode): Promise<boolean> {
    const ctx = this.ensureContext();
    try {
      let buffer = this.audioBufferCache.get(dataUri);
      if (!buffer) {
        const response = await fetch(dataUri);
        const arrayBuffer = await response.arrayBuffer();
        buffer = await ctx.decodeAudioData(arrayBuffer);
        this.audioBufferCache.set(dataUri, buffer);
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(targetGain);
      source.start(0);
      return true;
    } catch (e) {
      console.warn("Failed to decode or play custom audio data:", e);
      return false;
    }
  }

  /**
   * Simon musical tone synthesis (Pentatonic Major scale)
   */
  public playSimonTone(boxIndex: number, durationSec = 0.35) {
    if (this.isMuted || this.masterVolume <= 0) return;

    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return;

      const PENTATONIC_SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25]; // C4, D4, E4, G4, A4, C5, D5, E5
      const freq = PENTATONIC_SCALE[Math.abs(boxIndex - 1) % PENTATONIC_SCALE.length];

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const oscHarmonic = ctx.createOscillator();
      const toneGain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);

      oscHarmonic.type = "triangle";
      oscHarmonic.frequency.setValueAtTime(freq * 2, now);

      toneGain.gain.setValueAtTime(0, now);
      toneGain.gain.linearRampToValueAtTime(0.4, now + 0.02);
      toneGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      osc.connect(toneGain);
      oscHarmonic.connect(toneGain);
      toneGain.connect(this.masterGain);

      osc.start(now);
      oscHarmonic.start(now);

      osc.stop(now + durationSec + 0.05);
      oscHarmonic.stop(now + durationSec + 0.05);
    } catch (e) {
      console.warn("Simon tone error:", e);
    }
  }

  // =========================================================================
  // Procedural Sound Synthesizers for Built-in Packs
  // =========================================================================

  private synthesizeSfx(type: SoundEffectType, preset: SoundPackId, destination: GainNode) {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    switch (preset) {
      case SoundPackId.ClassicArcade:
        this.synthClassicArcade(type, ctx, destination, now);
        break;
      case SoundPackId.MinimalDigital:
        this.synthMinimalDigital(type, ctx, destination, now);
        break;
      case SoundPackId.CartoonFun:
        this.synthCartoonFun(type, ctx, destination, now);
        break;
      case SoundPackId.TvQuiz:
      default:
        this.synthTvQuiz(type, ctx, destination, now);
        break;
    }
  }

  // -------------------------------------------------------------------------
  // 1. TV QUIZ PACK
  // -------------------------------------------------------------------------
  private synthTvQuiz(type: SoundEffectType, ctx: AudioContext, dest: GainNode, now: number) {
    switch (type) {
      case SoundEffectType.Buzzer: {
        // Metallic gong / deep quiz buzzer
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc1.type = "sawtooth";
        osc1.frequency.setValueAtTime(140, now);
        osc1.frequency.exponentialRampToValueAtTime(110, now + 0.35);

        osc2.type = "square";
        osc2.frequency.setValueAtTime(143, now); // Detuned for thick metallic ring
        osc2.frequency.exponentialRampToValueAtTime(108, now + 0.35);

        filter.type = "lowpass";
        filter.frequency.setValueAtTime(1800, now);
        filter.frequency.exponentialRampToValueAtTime(400, now + 0.4);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.65, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.6);
        osc2.stop(now + 0.6);
        break;
      }

      case SoundEffectType.Correct: {
        // Grand major triad chime / bell flourish (C5 -> E5 -> G5 -> C6)
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, i) => {
          const startTime = now + i * 0.07;
          const osc = ctx.createOscillator();
          const oscTri = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, startTime);

          oscTri.type = "triangle";
          oscTri.frequency.setValueAtTime(freq * 2, startTime);

          gain.gain.setValueAtTime(0, startTime);
          gain.gain.linearRampToValueAtTime(0.3, startTime + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.7);

          osc.connect(gain);
          oscTri.connect(gain);
          gain.connect(dest);

          osc.start(startTime);
          oscTri.start(startTime);
          osc.stop(startTime + 0.75);
          oscTri.stop(startTime + 0.75);
        });
        break;
      }

      case SoundEffectType.Incorrect: {
        // Low broadcast rejection tone (two low buzz pulses)
        [0, 0.16].forEach((offset) => {
          const t = now + offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(110, t);
          osc.frequency.linearRampToValueAtTime(80, t + 0.14);

          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(0.5, t + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

          osc.connect(gain);
          gain.connect(dest);

          osc.start(t);
          osc.stop(t + 0.16);
        });
        break;
      }

      case SoundEffectType.FalseStart: {
        // Dramatic emergency alarm siren
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(350, now);
        osc.frequency.linearRampToValueAtTime(750, now + 0.15);
        osc.frequency.linearRampToValueAtTime(350, now + 0.3);
        osc.frequency.linearRampToValueAtTime(800, now + 0.45);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.5, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(now);
        osc.stop(now + 0.6);
        break;
      }

      case SoundEffectType.RoundWin: {
        // Celebratory victory fanfare
        const notes = [
          { f: 523.25, d: 0.12, t: 0 },
          { f: 523.25, d: 0.12, t: 0.12 },
          { f: 523.25, d: 0.12, t: 0.24 },
          { f: 659.25, d: 0.25, t: 0.38 },
          { f: 783.99, d: 0.2, t: 0.65 },
          { f: 1046.5, d: 0.7, t: 0.85 },
        ];
        notes.forEach(({ f, d, t }) => {
          const startTime = now + t;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = "triangle";
          osc.frequency.setValueAtTime(f, startTime);

          gain.gain.setValueAtTime(0, startTime);
          gain.gain.linearRampToValueAtTime(0.4, startTime + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + d);

          osc.connect(gain);
          gain.connect(dest);

          osc.start(startTime);
          osc.stop(startTime + d + 0.05);
        });
        break;
      }

      case SoundEffectType.Explosion: {
        // Dramatic low impact gong + rumble
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();

        osc.type = "triangle";
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.exponentialRampToValueAtTime(35, now + 0.6);

        filter.type = "lowpass";
        filter.frequency.setValueAtTime(600, now);
        filter.frequency.exponentialRampToValueAtTime(80, now + 0.8);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.7, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        osc.start(now);
        osc.stop(now + 0.95);
        break;
      }

      case SoundEffectType.TimerTick: {
        // High-precision studio tick
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(1400, now);
        osc.frequency.exponentialRampToValueAtTime(800, now + 0.04);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.3, now + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.05);
        break;
      }
    }
  }

  // -------------------------------------------------------------------------
  // 2. CLASSIC ARCADE PACK (8-Bit Chiptune)
  // -------------------------------------------------------------------------
  private synthClassicArcade(type: SoundEffectType, ctx: AudioContext, dest: GainNode, now: number) {
    switch (type) {
      case SoundEffectType.Buzzer: {
        // Chiptune laser sweep up
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "square";
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(990, now + 0.18);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.4, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(now);
        osc.stop(now + 0.25);
        break;
      }

      case SoundEffectType.Correct: {
        // 8-bit Coin collect sound (B5 -> E6)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = "square";
        osc1.frequency.setValueAtTime(987.77, now); // B5

        osc2.type = "square";
        osc2.frequency.setValueAtTime(1318.51, now + 0.08); // E6

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.35, now + 0.005);
        gain.gain.setValueAtTime(0.35, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(dest);

        osc1.start(now);
        osc1.stop(now + 0.08);

        osc2.start(now + 0.08);
        osc2.stop(now + 0.4);
        break;
      }

      case SoundEffectType.Incorrect: {
        // 8-bit Downward crash / defeat slide
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(65, now + 0.28);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.45, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(now);
        osc.stop(now + 0.35);
        break;
      }

      case SoundEffectType.FalseStart: {
        // 8-bit siren warble
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "square";
        osc.frequency.setValueAtTime(700, now);
        osc.frequency.setValueAtTime(450, now + 0.08);
        osc.frequency.setValueAtTime(700, now + 0.16);
        osc.frequency.setValueAtTime(450, now + 0.24);

        gain.gain.setValueAtTime(0.35, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(now);
        osc.stop(now + 0.4);
        break;
      }

      case SoundEffectType.RoundWin: {
        // 8-bit Stage Clear fanfare arpeggio
        const seq = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
        seq.forEach((freq, i) => {
          const t = now + i * 0.06;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = "square";
          osc.frequency.setValueAtTime(freq, t);

          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(0.3, t + 0.005);
          gain.gain.exponentialRampToValueAtTime(0.001, t + (i === seq.length - 1 ? 0.4 : 0.08));

          osc.connect(gain);
          gain.connect(dest);

          osc.start(t);
          osc.stop(t + (i === seq.length - 1 ? 0.45 : 0.1));
        });
        break;
      }

      case SoundEffectType.Explosion: {
        // 8-bit White noise burst
        const bufferSize = ctx.sampleRate * 0.4;
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          output[i] = Math.random() * 2 - 1;
        }

        const whiteNoise = ctx.createBufferSource();
        whiteNoise.buffer = noiseBuffer;

        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(1200, now);
        filter.frequency.exponentialRampToValueAtTime(60, now + 0.38);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.6, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

        whiteNoise.connect(filter);
        filter.connect(gain);
        gain.connect(dest);

        whiteNoise.start(now);
        break;
      }

      case SoundEffectType.TimerTick: {
        // 8-bit Hi-hat / click
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(900, now);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.035);
        break;
      }
    }
  }

  // -------------------------------------------------------------------------
  // 3. MINIMAL DIGITAL PACK (Modern Clean UI)
  // -------------------------------------------------------------------------
  private synthMinimalDigital(type: SoundEffectType, ctx: AudioContext, dest: GainNode, now: number) {
    switch (type) {
      case SoundEffectType.Buzzer: {
        // Tactile organic click / pop
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(650, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.06);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.5, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(now);
        osc.stop(now + 0.08);
        break;
      }

      case SoundEffectType.Correct: {
        // Pure crystal bell ding (E6 -> A6)
        [
          { f: 1318.51, t: 0, d: 0.4 },
          { f: 1760.0, t: 0.06, d: 0.5 },
        ].forEach(({ f, t, d }) => {
          const startTime = now + t;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = "sine";
          osc.frequency.setValueAtTime(f, startTime);

          gain.gain.setValueAtTime(0, startTime);
          gain.gain.linearRampToValueAtTime(0.35, startTime + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + d);

          osc.connect(gain);
          gain.connect(dest);

          osc.start(startTime);
          osc.stop(startTime + d + 0.05);
        });
        break;
      }

      case SoundEffectType.Incorrect: {
        // Modern double-tap muted bump
        [0, 0.08].forEach((offset) => {
          const t = now + offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = "sine";
          osc.frequency.setValueAtTime(140, t);
          osc.frequency.exponentialRampToValueAtTime(60, t + 0.06);

          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(0.4, t + 0.005);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);

          osc.connect(gain);
          gain.connect(dest);

          osc.start(t);
          osc.stop(t + 0.08);
        });
        break;
      }

      case SoundEffectType.FalseStart: {
        // Futuristic double warning beep
        [0, 0.1].forEach((offset) => {
          const t = now + offset;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = "sine";
          osc.frequency.setValueAtTime(750, t);

          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(0.3, t + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);

          osc.connect(gain);
          gain.connect(dest);

          osc.start(t);
          osc.stop(t + 0.08);
        });
        break;
      }

      case SoundEffectType.RoundWin: {
        // Elegant ambient major 7th chord flourish
        const chord = [523.25, 659.25, 783.99, 987.77, 1318.51];
        chord.forEach((freq, i) => {
          const t = now + i * 0.04;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, t);

          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(0.25, t + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.8);

          osc.connect(gain);
          gain.connect(dest);

          osc.start(t);
          osc.stop(t + 0.85);
        });
        break;
      }

      case SoundEffectType.Explosion: {
        // Sub-bass cinematic drop
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(35, now + 0.5);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.6, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(now);
        osc.stop(now + 0.65);
        break;
      }

      case SoundEffectType.TimerTick: {
        // Subtle precision watch tick
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(2200, now);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.02);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.025);
        break;
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4. CARTOON FUN PACK (Playful / Kids Party)
  // -------------------------------------------------------------------------
  private synthCartoonFun(type: SoundEffectType, ctx: AudioContext, dest: GainNode, now: number) {
    switch (type) {
      case SoundEffectType.Buzzer: {
        // Funny klaxon / car horn (detuned double tone)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = "sawtooth";
        osc1.frequency.setValueAtTime(340, now);
        osc1.frequency.linearRampToValueAtTime(320, now + 0.2);

        osc2.type = "square";
        osc2.frequency.setValueAtTime(425, now);
        osc2.frequency.linearRampToValueAtTime(400, now + 0.2);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.45, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(dest);

        osc1.start(now);
        osc2.start(now);
        osc1.stop(now + 0.3);
        osc2.stop(now + 0.3);
        break;
      }

      case SoundEffectType.Correct: {
        // Joyful whistle / party slide up + confetti bell
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.exponentialRampToValueAtTime(1400, now + 0.2);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.4, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(now);
        osc.stop(now + 0.4);
        break;
      }

      case SoundEffectType.Incorrect: {
        // Cartoon spring "Boing" (pitch modulation wobble)
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const gain = ctx.createGain();

        lfo.type = "sine";
        lfo.frequency.setValueAtTime(25, now);

        lfoGain.gain.setValueAtTime(80, now);
        lfoGain.gain.exponentialRampToValueAtTime(5, now + 0.4);

        lfo.connect(osc.frequency);

        osc.type = "sine";
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.35);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.5, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

        lfo.start(now);
        osc.connect(gain);
        gain.connect(dest);

        osc.start(now);
        osc.stop(now + 0.5);
        lfo.stop(now + 0.5);
        break;
      }

      case SoundEffectType.FalseStart: {
        // Cartoon skid / whistle slide down
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(900, now);
        osc.frequency.exponentialRampToValueAtTime(150, now + 0.3);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.4, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(now);
        osc.stop(now + 0.4);
        break;
      }

      case SoundEffectType.RoundWin: {
        // Fun party celebration fanfare
        const fanfare = [
          { f: 523.25, t: 0, d: 0.1 },
          { f: 659.25, t: 0.1, d: 0.1 },
          { f: 783.99, t: 0.2, d: 0.1 },
          { f: 1046.5, t: 0.3, d: 0.4 },
        ];
        fanfare.forEach(({ f, t, d }) => {
          const startTime = now + t;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();

          osc.type = "triangle";
          osc.frequency.setValueAtTime(f, startTime);

          gain.gain.setValueAtTime(0, startTime);
          gain.gain.linearRampToValueAtTime(0.4, startTime + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + d);

          osc.connect(gain);
          gain.connect(dest);

          osc.start(startTime);
          osc.stop(startTime + d + 0.05);
        });
        break;
      }

      case SoundEffectType.Explosion: {
        // Comic balloon pop / comic boom
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "triangle";
        osc.frequency.setValueAtTime(250, now);
        osc.frequency.exponentialRampToValueAtTime(45, now + 0.25);

        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.65, now + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

        osc.connect(gain);
        gain.connect(dest);

        osc.start(now);
        osc.stop(now + 0.35);
        break;
      }

      case SoundEffectType.TimerTick: {
        // Cartoon cuckoo clock tick
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(850, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.04);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 0.055);
        break;
      }
    }
  }
}

export const soundEngine = new SoundEngine();

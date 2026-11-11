import { SoundEffectType, SoundPackId } from "../types/enums";
import { SoundSettingsState } from "../types/sound";
import { loadCustomSoundFiles, saveCustomSoundFile, deleteCustomSoundFile } from "./customSoundStorage";
import { synthTvQuiz } from "./sound/packs/tvQuiz";
import { synthClassicArcade } from "./sound/packs/classicArcade";
import { synthMinimalDigital } from "./sound/packs/minimalDigital";
import { synthCartoonFun } from "./sound/packs/cartoonFun";

const PENTATONIC_SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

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
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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

      const customDataUri =
        customUrlOverride || (this.currentPresetId === SoundPackId.Custom ? this.customFiles[type] : undefined);

      if (customDataUri) {
        const cacheKey = customUrlOverride ? `override:${customUrlOverride}` : type;
        const playedCustom = await this.playCustomAudioBuffer(cacheKey, customDataUri, this.masterGain);
        if (playedCustom) return;
      }

      const activePack = this.currentPresetId === SoundPackId.Custom ? SoundPackId.TvQuiz : this.currentPresetId;
      this.synthesizeSfx(type, activePack, this.masterGain);
    } catch (e) {
      console.warn(`Failed to play sound effect ${type}:`, e);
    }
  }

  /**
   * Preview playback method for Settings Modal. Bypasses global mute and disconnects previewGain after playback.
   */
  public async previewSfx(type: SoundEffectType, customUrlOverride?: string) {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const previewGain = ctx.createGain();
      const previewVolume = this.isMuted ? 0.7 : Math.max(0.4, this.masterVolume);
      previewGain.gain.setValueAtTime(previewVolume, ctx.currentTime);
      previewGain.connect(ctx.destination);

      const safeDisconnect = () => {
        try {
          previewGain.disconnect();
        } catch {
          // already disconnected
        }
      };

      const customDataUri =
        customUrlOverride || (this.currentPresetId === SoundPackId.Custom ? this.customFiles[type] : undefined);

      if (customDataUri) {
        const cacheKey = customUrlOverride ? `override:${customUrlOverride}` : type;
        const playedCustom = await this.playCustomAudioBuffer(cacheKey, customDataUri, previewGain, safeDisconnect);
        if (playedCustom) return;
      }

      const activePack = this.currentPresetId === SoundPackId.Custom ? SoundPackId.TvQuiz : this.currentPresetId;
      const durationSec = this.synthesizeSfx(type, activePack, previewGain);
      setTimeout(safeDisconnect, Math.ceil((durationSec + 0.25) * 1000));
    } catch (e) {
      console.warn(`Preview error for ${type}:`, e);
    }
  }

  private decodeDataUriToArrayBuffer(dataUri: string): ArrayBuffer {
    const commaIdx = dataUri.indexOf(",");
    const meta = commaIdx >= 0 ? dataUri.slice(0, commaIdx) : "";
    const payload = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
    if (meta.includes(";base64")) {
      const binary = atob(payload.trim());
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return bytes.buffer;
    }
    return new TextEncoder().encode(decodeURIComponent(payload)).buffer;
  }

  /**
   * Plays a custom audio buffer decoded from Data URI or Blob URL, keyed cleanly by cacheKey.
   */
  private async playCustomAudioBuffer(
    cacheKey: string,
    dataUri: string,
    targetGain: GainNode,
    onEnded?: () => void
  ): Promise<boolean> {
    const ctx = this.ensureContext();
    try {
      let buffer = this.audioBufferCache.get(cacheKey);
      if (!buffer) {
        const arrayBuffer = dataUri.startsWith("data:")
          ? this.decodeDataUriToArrayBuffer(dataUri)
          : await (await fetch(dataUri)).arrayBuffer();
        buffer = await ctx.decodeAudioData(arrayBuffer);
        this.audioBufferCache.set(cacheKey, buffer);
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(targetGain);
      source.onended = () => {
        try {
          source.disconnect();
        } catch {
          // ignore
        }
        onEnded?.();
      };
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

  private synthesizeSfx(type: SoundEffectType, preset: SoundPackId, destination: GainNode): number {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    switch (preset) {
      case SoundPackId.ClassicArcade:
        return synthClassicArcade(type, ctx, destination, now);
      case SoundPackId.MinimalDigital:
        return synthMinimalDigital(type, ctx, destination, now);
      case SoundPackId.CartoonFun:
        return synthCartoonFun(type, ctx, destination, now);
      case SoundPackId.TvQuiz:
      default:
        return synthTvQuiz(type, ctx, destination, now);
    }
  }
}

export const soundEngine = new SoundEngine();

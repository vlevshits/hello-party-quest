import { SoundEffectType } from "../../types/enums";

/**
 * Procedural synthesizer pack function.
 * Schedules Web Audio nodes onto `dest` starting at `now` and returns
 * the approximate duration in seconds so temporary preview gain nodes can disconnect cleanly.
 */
export type SynthPackFn = (
  type: SoundEffectType,
  ctx: AudioContext,
  dest: GainNode,
  now: number
) => number;


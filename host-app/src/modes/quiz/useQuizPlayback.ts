import { useCallback, useRef, useState } from "react";
import { useLatest } from "@/hooks/infra/useLatest";
import type { QuizPlaybackSync } from "@/modes/types";
import { QuizMediaTrack } from "@/types/enums";

function computeLivePosition(playback: QuizPlaybackSync | null, nowMs: number): number {
  if (!playback) return 0;
  if (!playback.isPlaying) return playback.positionSec;
  const elapsedSec = Math.max(0, (nowMs - playback.anchorEpochMs) / 1000);
  return Math.max(0, playback.positionSec + elapsedSec * playback.playbackRate);
}

/**
 * Authoritative transition-only `QuizPlaybackSync` controller (`§3 Decision 5`).
 * Emits updates only on explicit playback transitions — never at 10 Hz during playback.
 */
export function useQuizPlayback() {
  const [playback, setPlayback] = useState<QuizPlaybackSync | null>(null);
  const playbackRef = useLatest(playback);
  const seqRef = useRef(0);
  const wasPlayingBeforeMasterPauseRef = useRef(false);

  const setTrackAndAsset = useCallback(
    (track: QuizMediaTrack, assetId: string | null, autoPlay = false) => {
      wasPlayingBeforeMasterPauseRef.current = false;
      if (!assetId) {
        setPlayback(null);
        return;
      }
      seqRef.current += 1;
      setPlayback({
        track,
        assetId,
        isPlaying: autoPlay,
        positionSec: 0,
        anchorEpochMs: Date.now(),
        playbackRate: 1,
        commandSeq: seqRef.current,
      });
    },
    []
  );

  const play = useCallback(
    (positionSec?: number) => {
      const current = playbackRef.current;
      if (!current || !current.assetId) return;
      const now = Date.now();
      const nextPos =
        positionSec !== undefined ? Math.max(0, positionSec) : computeLivePosition(current, now);
      seqRef.current += 1;
      setPlayback({
        ...current,
        isPlaying: true,
        positionSec: nextPos,
        anchorEpochMs: now,
        commandSeq: seqRef.current,
      });
    },
    [playbackRef]
  );

  const pause = useCallback(
    (positionSec?: number) => {
      const current = playbackRef.current;
      if (!current || !current.assetId) return;
      const now = Date.now();
      const nextPos =
        positionSec !== undefined ? Math.max(0, positionSec) : computeLivePosition(current, now);
      seqRef.current += 1;
      setPlayback({
        ...current,
        isPlaying: false,
        positionSec: nextPos,
        anchorEpochMs: now,
        commandSeq: seqRef.current,
      });
    },
    [playbackRef]
  );

  const seek = useCallback(
    (positionSec: number) => {
      const current = playbackRef.current;
      if (!current || !current.assetId) return;
      const now = Date.now();
      seqRef.current += 1;
      setPlayback({
        ...current,
        positionSec: Math.max(0, positionSec),
        anchorEpochMs: now,
        commandSeq: seqRef.current,
      });
    },
    [playbackRef]
  );

  const replay = useCallback(() => {
    const current = playbackRef.current;
    if (!current || !current.assetId) return;
    seqRef.current += 1;
    setPlayback({
      ...current,
      isPlaying: true,
      positionSec: 0,
      anchorEpochMs: Date.now(),
      commandSeq: seqRef.current,
    });
  }, [playbackRef]);

  const freezeForMasterPause = useCallback(() => {
    const current = playbackRef.current;
    if (!current || !current.isPlaying) {
      wasPlayingBeforeMasterPauseRef.current = false;
      return;
    }
    wasPlayingBeforeMasterPauseRef.current = true;
    const now = Date.now();
    seqRef.current += 1;
    setPlayback({
      ...current,
      isPlaying: false,
      positionSec: computeLivePosition(current, now),
      anchorEpochMs: now,
      commandSeq: seqRef.current,
    });
  }, [playbackRef]);

  const resumeFromMasterPause = useCallback(() => {
    if (!wasPlayingBeforeMasterPauseRef.current) return;
    wasPlayingBeforeMasterPauseRef.current = false;
    const current = playbackRef.current;
    if (!current || !current.assetId) return;
    seqRef.current += 1;
    setPlayback({
      ...current,
      isPlaying: true,
      anchorEpochMs: Date.now(),
      commandSeq: seqRef.current,
    });
  }, [playbackRef]);

  const reset = useCallback(() => {
    wasPlayingBeforeMasterPauseRef.current = false;
    setPlayback(null);
  }, []);

  return {
    playback,
    setTrackAndAsset,
    play,
    pause,
    seek,
    replay,
    freezeForMasterPause,
    resumeFromMasterPause,
    reset,
  };
}

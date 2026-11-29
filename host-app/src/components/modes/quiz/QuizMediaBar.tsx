import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { Badge, Button, Input } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { useLatest } from "@/hooks/infra/useLatest";
import { usePersistentState } from "@/hooks/infra/usePersistentState";
import { booleanCodec } from "@/lib/storage";
import { useResolvedQuizMedia } from "@/modes/quiz";
import type { QuizMediaAsset, QuizPlaybackSync, QuizSlide } from "@/modes/types";
import { QuizMediaKind, QuizMediaTrack, QuizSlideType, StorageKey } from "@/types/enums";

export interface QuizMediaBarProps {
  slide: QuizSlide | null;
  playback: QuizPlaybackSync | null;
  onPlay: (positionSec?: number) => void;
  onPause: (positionSec?: number) => void;
  onSeek: (positionSec: number) => void;
  onReplay: () => void;
  onSwitchTrack: (track: QuizMediaTrack) => void;
}

const MUTED_CODEC = booleanCodec(true);

function formatMediaTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function getExpectedPlaybackSec(playback: QuizPlaybackSync): number {
  if (!playback.isPlaying) return playback.positionSec;
  const elapsed = Math.max(0, (Date.now() - playback.anchorEpochMs) / 1000);
  return Math.max(0, playback.positionSec + elapsed * playback.playbackRate);
}

export function QuizMediaBar({
  slide,
  playback,
  onPlay,
  onPause,
  onSeek,
  onReplay,
  onSwitchTrack,
}: QuizMediaBarProps) {
  const t = useT();
  const [previewMuted, setPreviewMuted] = usePersistentState(
    StorageKey.QuizOperatorPreviewMuted,
    MUTED_CODEC
  );
  const [durationSec, setDurationSec] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const mediaElRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const playbackRef = useLatest(playback);

  const questionMedia: QuizMediaAsset | undefined = slide?.media;
  const revealMedia: QuizMediaAsset | undefined =
    slide?.type === QuizSlideType.Question ? slide.revealMedia : undefined;

  const activeTrack = playback?.track ?? QuizMediaTrack.Question;
  const activeAsset: QuizMediaAsset | undefined =
    activeTrack === QuizMediaTrack.Reveal && revealMedia
      ? revealMedia
      : questionMedia ?? revealMedia;

  const resolvedSrc = useResolvedQuizMedia(activeAsset);
  const commandSeq = playback?.commandSeq ?? 0;
  const isPlaying = playback?.isPlaying ?? false;
  const syncPosSec = playback?.positionSec ?? 0;
  const syncAnchorMs = playback?.anchorEpochMs ?? 0;
  const playbackRate = playback?.playbackRate ?? 1;

  useEffect(() => {
    setCurrentSec(0);
    setDurationSec(0);
  }, [activeAsset?.id, resolvedSrc]);

  const syncElementToPlayback = useCallback(
    (el: HTMLVideoElement | HTMLAudioElement | null) => {
      const sync = playbackRef.current;
      if (!el || !sync) return;
      const expected = getExpectedPlaybackSec(sync);
      if (Number.isFinite(expected) && el.readyState >= 1 && Math.abs(el.currentTime - expected) > 0.35) {
        el.currentTime = expected;
        setCurrentSec(expected);
      }
      if (sync.isPlaying) {
        Promise.resolve(el.play?.()).catch(() => {
          // Preview autoplay may be gated before first tap; projector remains authoritative
        });
      } else {
        el.pause();
      }
    },
    [playbackRef]
  );

  useEffect(() => {
    if (!resolvedSrc) return;
    syncElementToPlayback(mediaElRef.current);
  }, [commandSeq, resolvedSrc, isPlaying, syncPosSec, syncAnchorMs, playbackRate, syncElementToPlayback]);

  useEffect(() => {
    const el = mediaElRef.current;
    if (!el) return;
    el.muted = previewMuted;
  }, [previewMuted, resolvedSrc]);

  const handleLoadedMetadata = (el: HTMLVideoElement | HTMLAudioElement) => {
    setDurationSec(el.duration || 0);
    syncElementToPlayback(el);
  };

  if (!activeAsset) return null;

  const isAudioOrVideo =
    activeAsset.kind === QuizMediaKind.Audio ||
    activeAsset.kind === QuizMediaKind.Video;

  return (
    <div className="rounded-2xl border border-border/80 bg-card/60 dark:bg-zinc-900/40 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant="outline" className="border-indigo-500/40 text-indigo-600 dark:text-indigo-400">
            {activeTrack === QuizMediaTrack.Reveal
              ? t("quizMediaRevealTrack")
              : t("quizMediaQuestionTrack")}
          </Badge>
          <span className="text-xs font-mono text-muted-foreground truncate max-w-[220px]">
            {activeAsset.fileName}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {questionMedia && revealMedia && (
            <>
              <Button
                type="button"
                variant={activeTrack === QuizMediaTrack.Question ? "primary" : "outline"}
                size="sm"
                onClick={() => onSwitchTrack(QuizMediaTrack.Question)}
              >
                {t("quizMediaQuestionTrack")}
              </Button>
              <Button
                type="button"
                variant={activeTrack === QuizMediaTrack.Reveal ? "primary" : "outline"}
                size="sm"
                onClick={() => onSwitchTrack(QuizMediaTrack.Reveal)}
              >
                {t("quizMediaRevealTrack")}
              </Button>
            </>
          )}

          {isAudioOrVideo && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={previewMuted}
              onClick={() => setPreviewMuted((prev) => !prev)}
              aria-label={
                previewMuted ? t("quizMediaUnmutePreview") : t("quizMediaMutePreview")
              }
              className="gap-1.5"
            >
              {previewMuted ? (
                <VolumeX className="w-3.5 h-3.5 text-muted-foreground" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              )}
              <span>
                {previewMuted ? t("quizMediaUnmutePreview") : t("quizMediaMutePreview")}
              </span>
            </Button>
          )}
        </div>
      </div>

      {resolvedSrc && activeAsset.kind === QuizMediaKind.Image && (
        <img
          src={resolvedSrc}
          alt={activeAsset.fileName}
          className="max-h-36 rounded-xl object-contain bg-black/20 mx-auto"
        />
      )}

      {resolvedSrc && activeAsset.kind === QuizMediaKind.Video && (
        <video
          ref={(node) => {
            mediaElRef.current = node;
          }}
          src={resolvedSrc}
          muted={previewMuted}
          playsInline
          onLoadedMetadata={(e) => handleLoadedMetadata(e.currentTarget)}
          onTimeUpdate={(e) => setCurrentSec(e.currentTarget.currentTime)}
          onEnded={(e) => onPause(e.currentTarget.duration || durationSec)}
          className="max-h-36 w-full rounded-xl bg-black object-contain"
        >
          <track kind="captions" />
        </video>
      )}

      {resolvedSrc && activeAsset.kind === QuizMediaKind.Audio && (
        <audio
          ref={(node) => {
            mediaElRef.current = node;
          }}
          src={resolvedSrc}
          muted={previewMuted}
          onLoadedMetadata={(e) => handleLoadedMetadata(e.currentTarget)}
          onTimeUpdate={(e) => setCurrentSec(e.currentTarget.currentTime)}
          onEnded={(e) => onPause(e.currentTarget.duration || durationSec)}
        >
          <track kind="captions" />
        </audio>
      )}

      {isAudioOrVideo && (
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => (isPlaying ? onPause(currentSec) : onPlay(currentSec))}
            aria-label={isPlaying ? t("quizMediaPause") : t("quizMediaPlay")}
            className="gap-1.5"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? t("quizMediaPause") : t("quizMediaPlay")}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onReplay}
            aria-label={t("quizMediaReplay")}
            className="gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t("quizMediaReplay")}</span>
          </Button>

          <Input
            type="range"
            min={0}
            max={Math.max(1, Math.ceil(durationSec))}
            step={0.1}
            disabled={durationSec <= 0}
            value={Math.min(currentSec, Math.max(1, durationSec))}
            aria-label={t("quizMediaPreview")}
            aria-valuetext={`${formatMediaTime(currentSec)} / ${formatMediaTime(durationSec)}`}
            onChange={(e) => {
              const nextSec = Number(e.target.value) || 0;
              setCurrentSec(nextSec);
              onSeek(nextSec);
            }}
            className="flex-1 min-w-[120px] accent-indigo-500"
          />

          <span className="text-xs font-mono tabular-nums text-muted-foreground shrink-0">
            {formatMediaTime(currentSec)} / {formatMediaTime(durationSec)}
          </span>
        </div>
      )}
    </div>
  );
}

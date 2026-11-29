import { useCallback, useEffect, useRef, useState } from "react";
import { Music, VolumeX } from "lucide-react";
import { Badge } from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { useLatest } from "@/hooks/infra/useLatest";
import { cn } from "@/lib/utils";
import { useResolvedQuizMedia } from "@/modes/quiz";
import type { QuizMediaAsset, QuizPlaybackSync } from "@/modes/types";
import { QuizMediaKind } from "@/types/enums";

export type QuizMediaStageSize = "default" | "compact" | "hero" | "split";

export interface QuizMediaStageProps {
  asset: QuizMediaAsset | undefined;
  playback: QuizPlaybackSync | null;
  compact?: boolean;
  size?: QuizMediaStageSize;
}

const MEDIA_SIZE_CLASSES: Record<QuizMediaStageSize, string> = {
  compact: "max-h-[min(26vh,230px)]",
  default: "max-h-[min(40vh,360px)]",
  split: "max-h-[min(52vh,460px)]",
  hero: "max-h-[min(48vh,430px)]",
};

function getExpectedPlaybackSec(playback: QuizPlaybackSync): number {
  if (!playback.isPlaying) return playback.positionSec;
  const elapsed = Math.max(0, (Date.now() - playback.anchorEpochMs) / 1000);
  return Math.max(0, playback.positionSec + elapsed * playback.playbackRate);
}

export function QuizMediaStage({
  asset,
  playback,
  compact = false,
  size,
}: QuizMediaStageProps) {
  const t = useT();
  const resolvedSrc = useResolvedQuizMedia(asset);
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const [autoplayMutedFallback, setAutoplayMutedFallback] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);

  const playbackRef = useLatest(playback);
  const commandSeq = playback?.commandSeq ?? 0;
  const assetId = playback?.assetId ?? null;
  const isPlaying = playback?.isPlaying ?? false;
  const anchorEpochMs = playback?.anchorEpochMs ?? 0;

  useEffect(() => {
    setAutoplayMutedFallback(false);
  }, [resolvedSrc, asset?.id]);

  useEffect(() => {
    setHasEnded(false);
  }, [commandSeq, assetId, resolvedSrc, isPlaying, anchorEpochMs]);

  const syncElementToPlayback = useCallback(
    (el: HTMLVideoElement | HTMLAudioElement | null) => {
      const sync = playbackRef.current;
      if (!el || !sync) return;

      const expectedSec = getExpectedPlaybackSec(sync);
      if (
        Number.isFinite(expectedSec) &&
        el.readyState >= 1 &&
        Math.abs(el.currentTime - expectedSec) > 0.35
      ) {
        el.currentTime = expectedSec;
      }

      if (sync.isPlaying) {
        el.muted = false;
        Promise.resolve(el.play?.()).catch((err: unknown) => {
          const name = (err as { name?: string } | null)?.name;
          if (name === "NotAllowedError") {
            el.muted = true;
            setAutoplayMutedFallback(true);
            void Promise.resolve(el.play?.()).catch(() => {});
          }
        });
      } else {
        el.pause();
      }
    },
    [playbackRef]
  );

  // Immediate seek + play/pause on transition (`commandSeq` or `assetId` change)
  useEffect(() => {
    if (!resolvedSrc) return;
    syncElementToPlayback(mediaRef.current);
  }, [commandSeq, assetId, isPlaying, resolvedSrc, syncElementToPlayback]);

  // Drift check every 1000 ms while playing (`> 0.35s` threshold)
  useEffect(() => {
    if (!isPlaying || !resolvedSrc) return;
    const interval = setInterval(() => {
      const el = mediaRef.current;
      const sync = playbackRef.current;
      if (!el || !sync || !sync.isPlaying) return;
      const expectedSec = getExpectedPlaybackSec(sync);
      if (Number.isFinite(expectedSec) && Math.abs(el.currentTime - expectedSec) > 0.35) {
        el.currentTime = expectedSec;
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isPlaying, resolvedSrc, playbackRef]);

  if (!asset || !resolvedSrc) return null;

  const showActivePlaying = isPlaying && !hasEnded;
  const resolvedSize: QuizMediaStageSize = size ?? (compact ? "compact" : "default");
  const mediaHeightClass = MEDIA_SIZE_CLASSES[resolvedSize];

  return (
    <div className="relative w-full flex flex-col items-center justify-center gap-3">
      {asset.kind === QuizMediaKind.Image && (
        <div className="rounded-3xl border border-border/80 bg-card/60 dark:bg-zinc-900/50 p-2 shadow-2xl max-w-4xl w-full flex items-center justify-center overflow-hidden">
          <img
            src={resolvedSrc}
            alt={asset.fileName}
            className={cn(mediaHeightClass, "w-auto max-w-full rounded-2xl object-contain")}
          />
        </div>
      )}

      {asset.kind === QuizMediaKind.Video && (
        <div className="relative rounded-3xl border border-border/80 bg-black p-1 shadow-2xl max-w-4xl w-full overflow-hidden">
          <video
            ref={(node) => {
              mediaRef.current = node;
            }}
            src={resolvedSrc}
            playsInline
            onLoadedMetadata={(e) => syncElementToPlayback(e.currentTarget)}
            onEnded={() => setHasEnded(true)}
            className={cn(mediaHeightClass, "w-full rounded-2xl object-contain bg-black")}
          >
            <track kind="captions" />
          </video>
        </div>
      )}

      {asset.kind === QuizMediaKind.Audio && (
        <div className="rounded-3xl border border-indigo-500/40 bg-indigo-500/10 dark:bg-indigo-950/30 px-8 py-5 flex items-center gap-5 shadow-xl">
          <audio
            ref={(node) => {
              mediaRef.current = node;
            }}
            src={resolvedSrc}
            onLoadedMetadata={(e) => syncElementToPlayback(e.currentTarget)}
            onEnded={() => setHasEnded(true)}
          >
            <track kind="captions" />
          </audio>
          <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <Music className={cn("w-7 h-7", showActivePlaying && "animate-pulse")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 font-mono">
              {showActivePlaying ? t("quizMediaAudioPlaying") : asset.fileName}
            </span>
            <div className="flex items-end gap-1.5 h-6">
              {[0.5, 0.9, 0.65, 1, 0.75, 0.55].map((heightRatio, idx) => (
                <span
                  key={`${asset.id}-bar-${idx === 0 ? "a" : idx === 1 ? "b" : idx === 2 ? "c" : idx === 3 ? "d" : idx === 4 ? "e" : "f"}`}
                  style={{ height: `${Math.round(heightRatio * 100)}%` }}
                  className={cn(
                    "w-2 rounded-full bg-indigo-500/80 transition-all",
                    showActivePlaying ? "animate-pulse" : "opacity-40"
                  )}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {autoplayMutedFallback && (
        <Badge variant="warning" className="gap-1.5 font-sans">
          <VolumeX className="w-3.5 h-3.5" />
          <span>{t("quizAutoplayMutedNotice")}</span>
        </Badge>
      )}
    </div>
  );
}

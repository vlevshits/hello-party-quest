import { useEffect, useState } from "react";
import { isSafeQhMediaUrl } from "@/lib/jsonValidators";
import type { QuizMediaAsset } from "@/modes/types";
import { resolveQuizMediaSrc } from "@/services/quizMedia";
import { isTauriRuntime } from "@/services/serialReceiver";
import { QuizMediaSource } from "@/types/enums";

function resolveSyncQuizMediaSrc(
  asset: QuizMediaAsset | null | undefined
): string | null | undefined {
  if (!asset || !asset.url || asset.source !== QuizMediaSource.Local) return null;
  if (isSafeQhMediaUrl(asset.url) && isTauriRuntime()) {
    return asset.url;
  }
  return undefined;
}

export function useResolvedQuizMedia(
  asset: QuizMediaAsset | null | undefined
): string | null {
  const syncSrc = resolveSyncQuizMediaSrc(asset);
  const [asyncSrc, setAsyncSrc] = useState<string | null>(null);
  const assetId = asset?.id ?? null;
  const assetUrl = asset?.url ?? null;
  const assetSource = asset?.source ?? null;

  useEffect(() => {
    if (syncSrc !== undefined || !asset || !assetUrl) {
      setAsyncSrc(null);
      return;
    }

    let cancelled = false;
    let revokeFn: (() => void) | undefined;

    resolveQuizMediaSrc(asset)
      .then(({ src, revoke }) => {
        if (cancelled) {
          revoke?.();
          return;
        }
        revokeFn = revoke;
        setAsyncSrc(src);
      })
      .catch((err) => {
        console.warn("[useResolvedQuizMedia] Failed to resolve media src:", err);
        if (!cancelled) {
          setAsyncSrc(null);
        }
      });

    return () => {
      cancelled = true;
      revokeFn?.();
    };
  }, [syncSrc, asset, assetId, assetUrl, assetSource]);

  return syncSrc !== undefined ? syncSrc : asyncSrc;
}

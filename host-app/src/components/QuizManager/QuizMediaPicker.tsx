import { useEffect, useRef, useState } from "react";
import { AlertTriangle, FileAudio, FileImage, FileVideo, Trash2, Upload } from "lucide-react";
import {
  Alert,
  AlertDescription,
  Button,
  Input,
  Select,
} from "@/components/ui";
import { useT } from "@/contexts/I18nContext";
import { useToast } from "@/contexts/ToastContext";
import { useAsyncAction } from "@/hooks/infra/useAsyncAction";
import { usePlatform } from "@/hooks/infra/usePlatform";
import { useResolvedQuizMedia } from "@/modes/quiz";
import type { QuizMediaAsset } from "@/modes/types";
import {
  isWebmMedia,
  pickAndImportQuizMedia,
  uploadQuizMediaFile,
} from "@/services/quizMedia";
import { QuizMediaKind } from "@/types/enums";

export interface QuizMediaPickerProps {
  programId: string;
  asset?: QuizMediaAsset;
  label: string;
  allowedKinds?: QuizMediaKind[];
  onChange: (asset: QuizMediaAsset | undefined) => void;
  onAssetUploaded?: (assetId: string) => void;
}

const ACCEPT_BY_KIND: Record<QuizMediaKind, string> = {
  [QuizMediaKind.Image]: "image/*",
  [QuizMediaKind.Audio]: "audio/*",
  [QuizMediaKind.Video]: "video/*",
};

export function QuizMediaPicker({
  programId,
  asset,
  label,
  allowedKinds = [QuizMediaKind.Image, QuizMediaKind.Audio, QuizMediaKind.Video],
  onChange,
  onAssetUploaded,
}: QuizMediaPickerProps) {
  const t = useT();
  const { toast } = useToast();
  const { isIos, isTauri } = usePlatform();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const defaultKind = allowedKinds[0] ?? QuizMediaKind.Image;
  const [selectedKind, setSelectedKind] = useState<QuizMediaKind>(
    asset?.kind ?? defaultKind
  );

  useEffect(() => {
    setSelectedKind(asset?.kind ?? defaultKind);
  }, [asset?.id, asset?.url, asset?.kind, defaultKind]);

  const resolvedSrc = useResolvedQuizMedia(asset);
  const showWebmWarning = asset ? isWebmMedia(asset.fileName, asset.mimeType) : false;

  const { run: runUploadFile, isPending: isUploading } = useAsyncAction(
    async (file: File) => {
      const uploaded = await uploadQuizMediaFile(programId, file, selectedKind);
      onAssetUploaded?.(uploaded.id);
      onChange(uploaded);
    },
    {
      errorMessage: "Failed to upload quiz media file:",
      onError: () => toast.error(t("quizMediaUploadFailed")),
    }
  );

  const { run: runNativePick, isPending: isPicking } = useAsyncAction(
    async () => {
      const picked = await pickAndImportQuizMedia(programId, selectedKind);
      if (picked) {
        onAssetUploaded?.(picked.id);
        onChange(picked);
      }
    },
    {
      errorMessage: "Failed to pick native quiz media:",
      onError: () => toast.error(t("quizMediaUploadFailed")),
    }
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void runUploadFile(file);
  };

  const handleTriggerUpload = () => {
    if (!isTauri || isIos) {
      fileInputRef.current?.click();
      return;
    }
    void runNativePick();
  };

  return (
    <div className="rounded-xl border border-border/80 bg-muted/20 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground font-sans">
          {label}
        </span>

        {asset && (
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => onChange(undefined)}
            aria-label={t("quizRemoveMedia")}
            className="gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t("quizRemoveMedia")}</span>
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {allowedKinds.length > 1 && (
          <Select
            wrapperClassName="w-36"
            aria-label={t("quizMediaSelectKind")}
            value={selectedKind}
            onChange={(e) => setSelectedKind(e.target.value as QuizMediaKind)}
          >
            {allowedKinds.includes(QuizMediaKind.Image) && (
              <option value={QuizMediaKind.Image}>{t("quizMediaKindImage")}</option>
            )}
            {allowedKinds.includes(QuizMediaKind.Audio) && (
              <option value={QuizMediaKind.Audio}>{t("quizMediaKindAudio")}</option>
            )}
            {allowedKinds.includes(QuizMediaKind.Video) && (
              <option value={QuizMediaKind.Video}>{t("quizMediaKindVideo")}</option>
            )}
          </Select>
        )}

        <Button
          type="button"
          variant="secondary"
          size="md"
          disabled={isUploading || isPicking}
          onClick={handleTriggerUpload}
          className="gap-1.5 min-h-11"
        >
          <Upload className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          <span>{t("quizAttachLocalMedia")}</span>
        </Button>

        <Input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT_BY_KIND[selectedKind]}
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {showWebmWarning && (
        <Alert variant="warning">
          <AlertTriangle className="w-4 h-4" />
          <AlertDescription>{t("quizMediaWebmWarning")}</AlertDescription>
        </Alert>
      )}

      {asset && (
        <div className="rounded-xl border border-border/60 bg-card/60 p-2.5 space-y-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono truncate">
            {asset.kind === QuizMediaKind.Image && <FileImage className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-400" />}
            {asset.kind === QuizMediaKind.Audio && <FileAudio className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-400" />}
            {asset.kind === QuizMediaKind.Video && <FileVideo className="w-4 h-4 shrink-0 text-indigo-600 dark:text-indigo-400" />}
            <span className="truncate">{asset.fileName}</span>
          </div>

          {resolvedSrc && asset.kind === QuizMediaKind.Image && (
            <img
              src={resolvedSrc}
              alt={asset.fileName}
              className="max-h-40 w-full object-contain rounded-lg bg-black/20"
            />
          )}
          {resolvedSrc && asset.kind === QuizMediaKind.Audio && (
            <audio src={resolvedSrc} controls className="w-full">
              <track kind="captions" />
            </audio>
          )}
          {resolvedSrc && asset.kind === QuizMediaKind.Video && (
            <video src={resolvedSrc} controls playsInline className="max-h-44 w-full rounded-lg bg-black">
              <track kind="captions" />
            </video>
          )}
        </div>
      )}
    </div>
  );
}

import { CheckCircle2, XCircle, Target } from "lucide-react";
import { ButtonBox, RoundStatus } from "../../../modes/types";

interface ColorMatchPresenterViewProps {
  roundStatus: RoundStatus;
  targetBoxId: number | null;
  boxColors?: Record<number, string>;
  roundResult: "SUCCESS" | "FAILED" | null;
  boxes: ButtonBox[];
  language: "en" | "ru";
  t: (key: any) => string;
}

function getColorName(hex: string, lang: "en" | "ru"): string {
  const h = hex.toLowerCase();
  const names: Record<string, { en: string; ru: string }> = {
    "#ff0000": { en: "Red", ru: "Красный" },
    "#00ff00": { en: "Green", ru: "Зеленый" },
    "#0000ff": { en: "Blue", ru: "Синий" },
    "#ffff00": { en: "Yellow", ru: "Желтый" },
    "#ff00ff": { en: "Magenta", ru: "Пурпурный" },
    "#00ffff": { en: "Cyan", ru: "Голубой" },
    "#ff8000": { en: "Orange", ru: "Оранжевый" },
    "#8000ff": { en: "Purple", ru: "Фиолетовый" },
    "#ff0080": { en: "Pink", ru: "Розовый" },
  };
  return names[h]?.[lang] || names[h]?.en || hex;
}

export function ColorMatchPresenterView({
  roundStatus,
  targetBoxId,
  boxColors = {},
  roundResult,
  boxes,
  language,
  t,
}: ColorMatchPresenterViewProps) {
  const targetBox = boxes.find((b) => b.id === targetBoxId);
  const targetColorHex = targetBoxId !== null ? (boxColors[targetBoxId] || targetBox?.color || "#FF0000") : null;

  if (roundStatus === RoundStatus.Finished) {
    const success = roundResult === "SUCCESS";
    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        <div
          className={`w-32 h-32 rounded-full flex items-center justify-center border-4 border-white/20 shadow-2xl mb-6 ${
            success ? "bg-emerald-500 shadow-emerald-500/20" : "bg-red-500 shadow-red-500/20"
          }`}
        >
          {success ? <CheckCircle2 className="w-16 h-16 text-zinc-950" /> : <XCircle className="w-16 h-16 text-zinc-950" />}
        </div>
        <h1
          className={`text-4xl md:text-6xl font-black tracking-wide uppercase ${
            success ? "text-emerald-400" : "text-red-400"
          }`}
        >
          {success ? t("statusSuccess") : t("statusFailed")}
        </h1>
        <p className="text-zinc-400 text-sm mt-3 text-center max-w-sm">
          {success ? t("correctButtonPressed") : t("wrongButtonPressed")}
        </p>
      </div>
    );
  }

  if (roundStatus === RoundStatus.Active && targetColorHex) {
    return (
      <div className="flex flex-col items-center animate-in zoom-in duration-300">
        <div
          style={{
            backgroundColor: targetColorHex,
            boxShadow: `0 0 60px ${targetColorHex}90, 0 0 120px ${targetColorHex}40`,
          }}
          className="w-48 h-48 md:w-56 md:h-56 rounded-full border-4 border-white/30 mb-8 animate-pulse duration-1000"
        />
        <h2 className="text-zinc-500 font-black tracking-widest text-xs uppercase">{t("targetColorLabel")}</h2>
        <h1
          className="text-4xl md:text-6xl font-black mt-2 text-zinc-100 uppercase tracking-wide"
          style={{ textShadow: `0 0 30px ${targetColorHex}80` }}
        >
          {getColorName(targetColorHex, language)}
        </h1>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div className="w-24 h-24 rounded-full bg-amber-500/10 border-2 border-amber-500/30 flex items-center justify-center mb-6 animate-pulse">
        <Target className="w-10 h-10 text-amber-500" />
      </div>
      <h2 className="text-2xl font-black text-zinc-300 uppercase tracking-widest text-center">
        {t("projectorWaiting")}
      </h2>
    </div>
  );
}

export { ColorMatchPresenterView as PresenterView };

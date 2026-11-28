import { memo } from "react";
import { Zap } from "lucide-react";
import { ButtonBox, BoxEventStatus } from "../../../modes/types";
import { useT } from "../../../contexts/I18nContext";

interface SimplePresenterViewProps {
  boxes: ButtonBox[];
}

export const SimplePresenterView = memo(function SimplePresenterView({ boxes }: SimplePresenterViewProps) {
  const t = useT();
  return (
    <div className="w-full max-w-6xl grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 animate-in fade-in duration-300">
      {boxes.map((box) => {
        const isPressed = box.lastEvent === BoxEventStatus.Pressed;
        return (
          <div
            key={box.id}
            style={{
              borderColor: isPressed ? box.color : undefined,
              boxShadow: isPressed ? `0 0 25px ${box.color}30` : undefined,
              background: isPressed ? `${box.color}12` : undefined,
            }}
            className={`flex flex-col items-center justify-center p-8 rounded-3xl border-2 transition-all duration-150 ${isPressed
                ? "scale-105"
                : "border-border bg-card/80 dark:bg-zinc-950/60 opacity-85"
              }`}
          >
            <div
              style={{
                backgroundColor: isPressed ? box.color : undefined,
                boxShadow: isPressed ? `0 0 20px ${box.color}` : undefined,
              }}
              className={`w-20 h-20 rounded-full border flex items-center justify-center transition-all duration-150 ${isPressed
                  ? "border-white/20"
                  : "bg-secondary dark:bg-zinc-800 border-border"
                }`}
            >
              <Zap className={`w-8 h-8 ${isPressed ? "text-white animate-pulse" : "text-muted-foreground"}`} />
            </div>
            <span className="text-sm font-bold text-foreground/80 mt-5 tracking-wide">{box.name}</span>
            <span
              style={isPressed ? { color: box.color } : undefined}
              className={`text-xs font-black uppercase mt-2 tracking-widest ${isPressed ? "animate-pulse" : "text-muted-foreground"
                }`}
            >
              {isPressed ? t("statusPressed") : t("statusIdle")}
            </span>
          </div>
        );
      })}
    </div>
  );
});

export { SimplePresenterView as PresenterView };

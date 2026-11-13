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
              borderColor: isPressed ? box.color : "rgba(39, 39, 42, 0.4)",
              boxShadow: isPressed ? `0 0 25px ${box.color}30` : "none",
              background: isPressed ? `${box.color}0a` : "rgba(9, 9, 11, 0.6)",
            }}
            className={`flex flex-col items-center justify-center p-8 rounded-3xl border-2 transition-all duration-150 ${isPressed ? "scale-105 border-opacity-100" : "opacity-80"
              }`}
          >
            <div
              style={{
                backgroundColor: isPressed ? box.color : "#1f1f23",
                boxShadow: isPressed ? `0 0 20px ${box.color}` : "none",
              }}
              className="w-20 h-20 rounded-full border border-white/10 flex items-center justify-center transition-all duration-150"
            >
              <Zap className={`w-8 h-8 ${isPressed ? "text-white animate-pulse" : "text-zinc-600"}`} />
            </div>
            <span className="text-sm font-bold text-zinc-400 mt-5 tracking-wide">{box.name}</span>
            <span
              style={{ color: isPressed ? box.color : "#52525b" }}
              className={`text-xs font-black uppercase mt-2 tracking-widest ${isPressed ? "animate-pulse" : ""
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

import { cn } from "../../../lib/utils";

export interface ColorPickerProps {
  value: string;
  onChange: (hexColor: string) => void;
  label?: React.ReactNode;
  className?: string;
  disabled?: boolean;
}

export function ColorPicker({
  value,
  onChange,
  label,
  className,
  disabled = false,
}: ColorPickerProps) {
  return (
    <div className={cn("flex items-center justify-between text-xs", className)}>
      {label && <span className="text-zinc-400 font-sans">{label}</span>}
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="w-7 h-7 bg-transparent border-0 rounded-lg cursor-pointer transition-transform duration-200 hover:scale-[1.1] active:scale-[0.95] disabled:opacity-50 disabled:cursor-not-allowed [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-zinc-800"
        />
        <span className="font-mono text-[11px] uppercase text-zinc-400 tracking-wider">
          {value}
        </span>
      </div>
    </div>
  );
}

import * as React from "react";
import {
  Bold,
  Italic,
  List,
  ListOrdered,
  RemoveFormatting,
  Underline,
} from "lucide-react";
import { useOptionalT } from "@/contexts/I18nContext";
import { isRichTextEmpty, sanitizeRichText, toEditableRichHtml } from "@/lib/richText";
import { cn } from "@/lib/utils";
import { Button } from "../primitives/button";

export interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  minHeightClassName?: string;
  className?: string;
}

interface ToolbarAction {
  command: string;
  labelKey:
    | "rteBold"
    | "rteItalic"
    | "rteUnderline"
    | "rteBulletList"
    | "rteOrderedList"
    | "rteClearFormat";
  fallbackLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TOOLBAR_ACTIONS: readonly ToolbarAction[] = [
  { command: "bold", labelKey: "rteBold", fallbackLabel: "Bold", icon: Bold },
  { command: "italic", labelKey: "rteItalic", fallbackLabel: "Italic", icon: Italic },
  { command: "underline", labelKey: "rteUnderline", fallbackLabel: "Underline", icon: Underline },
  {
    command: "insertUnorderedList",
    labelKey: "rteBulletList",
    fallbackLabel: "Bulleted list",
    icon: List,
  },
  {
    command: "insertOrderedList",
    labelKey: "rteOrderedList",
    fallbackLabel: "Numbered list",
    icon: ListOrdered,
  },
  {
    command: "removeFormat",
    labelKey: "rteClearFormat",
    fallbackLabel: "Clear formatting",
    icon: RemoveFormatting,
  },
];

export function RichTextEditor({
  value,
  onChange,
  placeholder,
  ariaLabel,
  minHeightClassName = "min-h-[96px]",
  className,
}: RichTextEditorProps) {
  const t = useOptionalT();
  const editorRef = React.useRef<HTMLDivElement>(null);
  const lastEmittedRef = React.useRef<string>(value);

  React.useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value === lastEmittedRef.current && el.innerHTML !== "") return;
    const nextHtml = toEditableRichHtml(value);
    if (el.innerHTML !== nextHtml) {
      el.innerHTML = nextHtml;
    }
    lastEmittedRef.current = value;
  }, [value]);

  const emitFromDom = React.useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const sanitized = sanitizeRichText(el.innerHTML);
    const normalized = isRichTextEmpty(sanitized) ? "" : sanitized;
    lastEmittedRef.current = normalized;
    onChange(normalized);
  }, [onChange]);

  const runCommand = (command: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    if (typeof document.execCommand === "function") {
      document.execCommand(command, false);
    }
    emitFromDom();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const plain = e.clipboardData?.getData("text/plain");
    if (plain === undefined) return;
    e.preventDefault();
    if (typeof document.execCommand === "function") {
      document.execCommand("insertText", false, plain);
    } else if (editorRef.current) {
      editorRef.current.textContent = `${editorRef.current.textContent ?? ""}${plain}`;
    }
    emitFromDom();
  };

  const isEmpty = isRichTextEmpty(value);

  return (
    <div
      className={cn(
        "rounded-xl border border-input bg-card dark:bg-zinc-950/80 shadow-inner overflow-hidden focus-within:ring-1 focus-within:ring-ring transition-all",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-1 border-b border-border/60 bg-muted/40 px-2 py-1">
        {TOOLBAR_ACTIONS.map((action) => {
          const Icon = action.icon;
          const label = t?.(action.labelKey) ?? action.fallbackLabel;
          return (
            <Button
              key={action.command}
              type="button"
              variant="ghost"
              size="xs"
              aria-label={label}
              title={label}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => runCommand(action.command)}
              className="min-h-11 min-w-11 px-2 text-muted-foreground hover:text-foreground"
            >
              <Icon className="w-3.5 h-3.5" />
            </Button>
          );
        })}
      </div>

      <div className="relative">
        {isEmpty && placeholder && (
          <span className="pointer-events-none absolute left-3 top-2.5 text-sm text-muted-foreground/50 select-none">
            {placeholder}
          </span>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={ariaLabel}
          onInput={emitFromDom}
          onPaste={handlePaste}
          className={cn(
            "w-full px-3 py-2.5 text-sm text-foreground font-sans focus:outline-none leading-relaxed",
            "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-bold [&_em]:italic [&_u]:underline",
            minHeightClassName
          )}
        />
      </div>
    </div>
  );
}

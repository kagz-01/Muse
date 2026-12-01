import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import * as Icons from "lucide-react";

interface Props {
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  onError?: (error: Error) => void;
  id?: string;
  autoFocus?: boolean;
  placeholder?: string;
  className?: string;
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
}

export default function EmojiInput({
  value,
  onChange,
  onKeyDown,
  onError,
  id,
  autoFocus = false,
  placeholder,
  className = "",
  multiline = false,
  rows = 2,
  maxLength,
}: Props) {
  const [showPicker, setShowPicker] = useState(false);
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const pickerRootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onErrorRef = useRef(onError);
  const pickerId = useId();
  valueRef.current = value;
  onChangeRef.current = onChange;
  onErrorRef.current = onError;

  useEffect(() => {
    if (!showPicker) return;
    let cancelled = false;
    let picker: HTMLElement | null = null;
    const handleEmojiClick: EventListener = (event) => {
      const emoji = (event as CustomEvent<{ unicode?: unknown }>).detail?.unicode;
      if (typeof emoji !== "string" || !emoji) return;
      const input = inputRef.current;
      const currentValue = valueRef.current;
      const start = input?.selectionStart ?? currentValue.length;
      const end = input?.selectionEnd ?? currentValue.length;
      onChangeRef.current(
        `${currentValue.slice(0, start)}${emoji}${currentValue.slice(end)}`,
      );
      if (input) {
        globalThis.setTimeout(() => {
          input.focus();
          input.setSelectionRange(start + emoji.length, start + emoji.length);
        }, 0);
      }
      setShowPicker(false);
    };

    void import("emoji-picker-element").then(() => {
      if (cancelled || !pickerRootRef.current) return;
      picker = document.createElement("emoji-picker");
      picker.className = "light";
      picker.style.cssText =
        "--background: #111318; --border-color: rgba(255,255,255,0.1); --indicator-color: #6366f1; --button-hover-background: rgba(255,255,255,0.05);";
      picker.addEventListener("emoji-click", handleEmojiClick);
      pickerRootRef.current.replaceChildren(picker);
    }).catch((error: unknown) => {
      if (!cancelled) {
        onErrorRef.current?.(
          error instanceof Error ? error : new Error("Unable to load emoji picker."),
        );
        setShowPicker(false);
      }
    });

    return () => {
      cancelled = true;
      picker?.removeEventListener("emoji-click", handleEmojiClick);
      pickerRootRef.current?.replaceChildren();
    };
  }, [showPicker]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setShowPicker(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative w-full" ref={containerRef}>
      {multiline
        ? (
          <textarea
            id={id}
            autoFocus={autoFocus}
            ref={(element) => {
              inputRef.current = element;
            }}
            value={value}
            onChange={(event) => onChange(event.currentTarget.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            rows={rows}
            maxLength={maxLength}
            className={`${className} pr-12`}
          />
        )
        : (
          <input
            id={id}
            autoFocus={autoFocus}
            ref={(element) => {
              inputRef.current = element;
            }}
            type="text"
            value={value}
            onChange={(event) => onChange(event.currentTarget.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            maxLength={maxLength}
            className={`${className} pr-12`}
          />
        )}
      <button
        type="button"
        aria-label="Choose emoji"
        aria-expanded={showPicker}
        aria-controls={pickerId}
        onClick={() => setShowPicker((current) => !current)}
        className={`absolute right-4 flex items-center justify-center text-gray-500 transition-colors hover:text-white ${
          multiline ? "top-4" : "top-1/2 -translate-y-1/2"
        }`}
      >
        <Icons.Smile size={18} />
      </button>
      {showPicker && (
        <div
          id={pickerId}
          ref={pickerRootRef}
          className="absolute right-0 top-full z-[200] mt-2 overflow-hidden rounded-2xl border border-white/10 bg-[#111318] shadow-2xl"
        />
      )}
    </div>
  );
}

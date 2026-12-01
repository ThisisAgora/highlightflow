"use client";

import { useEffect, useRef } from "react";

type Handler = (event: KeyboardEvent) => void;

/** "s", "space", "arrowleft", "mod+s", "escape" … */
export type ShortcutMap = Partial<Record<string, Handler>>;

function comboFor(event: KeyboardEvent): string {
  const key = event.key === " " ? "space" : event.key.toLowerCase();
  return event.metaKey || event.ctrlKey ? `mod+${key}` : key;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * Global keyboard shortcuts. Single-key shortcuts are ignored while typing in
 * a field; `mod+…` combos and `escape` still work there.
 */
export function useKeyboardShortcuts(shortcuts: ShortcutMap, enabled = true) {
  const ref = useRef(shortcuts);
  ref.current = shortcuts;

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.isComposing || event.repeat) return;
      const combo = comboFor(event);
      if (isTypingTarget(event.target) && !combo.startsWith("mod+") && combo !== "escape") return;
      if (event.shiftKey && !combo.startsWith("mod+")) return;
      const handler = ref.current[combo];
      if (!handler) return;
      event.preventDefault();
      handler(event);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}

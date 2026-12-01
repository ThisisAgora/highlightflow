"use client";

import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { acceptTagSuggestion, suggestTags } from "@/lib/search";

interface TagInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Existing tags in the library, most used first. */
  known: readonly string[];
}

/** Comma-separated tags with suggestions from tags already used in the library. */
export function TagInput({ id, value, onChange, known }: TagInputProps) {
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestions = focused ? suggestTags(value, known) : [];

  const accept = (tag: string) => {
    onChange(acceptTagSuggestion(value, tag));
    inputRef.current?.focus();
  };

  return (
    <div className="space-y-1.5">
      <Input
        id={id}
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          // Tab takes the first suggestion while a tag is half-typed.
          const fragment = value.split(",").pop()!.trim();
          if (e.key === "Tab" && !e.shiftKey && fragment && suggestions[0]) {
            e.preventDefault();
            accept(suggestions[0]);
          }
        }}
        placeholder="comma, separated, tags"
        autoComplete="off"
        aria-describedby={suggestions.length ? `${id}-suggestions` : undefined}
      />
      {suggestions.length > 0 && (
        <div id={`${id}-suggestions`} className="flex flex-wrap items-center gap-1" aria-label="Suggested tags">
          <span className="text-[11px] text-muted-foreground">Suggestions:</span>
          {suggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              // mousedown, not click: keeps focus in the field so the list doesn't close first
              onMouseDown={(e) => {
                e.preventDefault();
                accept(tag);
              }}
              className="rounded-full border px-2 py-0.5 text-[11px] hover:border-primary hover:text-primary"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

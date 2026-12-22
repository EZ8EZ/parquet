"use client";
import { useId } from "react";
import { cn } from "@/lib/ui";

/** Two ways it could be, one thumb that slides between them. Native radios: arrow keys and screen readers just work. */
export function Fork({ label, options, value, onChange, className }) {
  const name = useId();
  const i = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div role="radiogroup" aria-label={label} className={cn("relative grid grid-cols-2 rounded-full bg-bg p-1", className)}>
      <span aria-hidden="true" className="fork-thumb absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-elevated shadow-[0_1px_4px_rgb(0_0_0/0.4)]" style={{ translate: i ? "100%" : "0%" }} />
      {options.map((o) => (
        <label key={o.value} className={cn("relative flex min-h-11 cursor-pointer select-none items-center justify-center gap-1.5 rounded-full px-2 text-center text-meta font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-text", o.value === value ? "text-ink" : "text-secondary")}>
          <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} className="sr-only" />
          {o.icon}
          {o.label}
        </label>
      ))}
    </div>
  );
}

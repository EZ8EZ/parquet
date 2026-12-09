"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/ui";

/**
 * THE MOTION KIT (D222), taken from the EZ Bets board (D219) for the rest of the public pages, in a
 * calmer key: motion answers a tap or a first sight, never loops, and with reduced motion everything
 * simply shows at rest. The CSS half is in app/globals.css under "Motion kit".
 */

const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * A number that counts to its value whenever the value changes (600 ms, ease-out). `from` counts up
 * on first sight instead of starting at the value. Renders `format(n)`.
 */
export function CountUp({ value, format = (n) => String(n), from = null }) {
  const [shown, setShown] = useState(from ?? value);
  const last = useRef(from ?? value);
  useEffect(() => {
    const start = last.current;
    if (!Number.isFinite(value) || !Number.isFinite(start) || start === value || reduced()) {
      last.current = value;
      setShown(value);
      return undefined;
    }
    let raf;
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 600);
      setShown(k < 1 ? start + (value - start) * (1 - (1 - k) ** 3) : value);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      last.current = value;
    };
  }, [value]);
  return format(shown);
}

/**
 * Plays its children's entrance once, when it first comes into sight: bars marked `.grow` fill from
 * the left, staggered by their `--d`. Without script nothing is armed, so the bars simply show.
 */
export function Reveal({ as: As = "div", className, children, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window) || reduced()) return undefined;
    el.setAttribute("data-armed", "");
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          requestAnimationFrame(() => el.setAttribute("data-live", ""));
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <As ref={ref} data-reveal="" className={cn(className)} {...rest}>
      {children}
    </As>
  );
}

"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * D225: makes a link to a spot on a page (/odds#odds-last-to-win) land on it. The browser jumps
 * to the target once, while the page is still arriving; on a slow load the content streams in
 * after the route's loading shell, the target is still in a hidden placeholder at that moment,
 * and the jump goes nowhere. This waits for the target to be laid out and brings it into view,
 * for a few seconds at most, and stops as soon as the reader scrolls, taps or types.
 */
const WINDOW_MS = 4000;

export function HashLanding() {
  const pathname = usePathname();
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    let frame = 0;
    let done = false;
    const start = performance.now();
    const stop = () => {
      done = true;
      cancelAnimationFrame(frame);
    };
    const events = ["wheel", "touchstart", "keydown", "pointerdown"];
    events.forEach((e) => window.addEventListener(e, stop, { passive: true, once: true }));
    const tick = () => {
      if (done) return;
      const el = document.getElementById(id);
      // laid out: not inside a hidden streaming placeholder (no boxes) and on the page
      if (el && el.getClientRects().length > 0) {
        const r = el.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= window.innerHeight) el.scrollIntoView({ block: "start" });
      }
      if (performance.now() - start < WINDOW_MS) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      stop();
      events.forEach((e) => window.removeEventListener(e, stop));
    };
  }, [pathname]);
  return null;
}

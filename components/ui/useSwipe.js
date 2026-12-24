"use client";
import { useRef } from "react";

/**
 * Horizontal swipe on touch (D236). Returns handlers to spread on an element.
 * Fires onLeft / onRight when a touch travels at least `min` px sideways and clearly
 * more sideways than down, so vertical scrolling is never taken over. Ignored when the
 * touch starts inside a control that owns horizontal gestures (inputs, sliders, tap
 * charts, scroll rails) or anything marked data-no-swipe. Buttons stay the accessible
 * route; the swipe is a shortcut for thumbs.
 */
const OWNS_X = 'input, textarea, select, [role="slider"], [data-no-swipe], [data-scrub], [data-rail], svg, .overflow-x-auto';

export function useSwipe({ onLeft, onRight, min = 56 } = {}) {
  const start = useRef(null);
  return {
    onTouchStart(e) {
      const t = e.touches?.[0];
      if (!t || e.touches.length > 1 || e.target?.closest?.(OWNS_X)) {
        start.current = null;
        return;
      }
      start.current = { x: t.clientX, y: t.clientY, at: Date.now() };
    },
    onTouchEnd(e) {
      const s = start.current;
      start.current = null;
      const t = e.changedTouches?.[0];
      if (!s || !t) return;
      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      if (Math.abs(dx) < min || Math.abs(dx) < 1.8 * Math.abs(dy) || Date.now() - s.at > 800) return;
      if (dx < 0) onLeft?.();
      else onRight?.();
    },
  };
}

"use client";
import { useEffect, useRef } from "react";

/**
 * Rendered inside a sideways-scrolling pill row: on mount, slides the row so the active pill
 * (aria-current="page") is fully visible. A later week or season sits past the right edge on a
 * phone, so without this the page opened with the selected pill half off-screen (D244).
 * Scrolls the row only, never the page.
 */
export function KeepActiveInView() {
  const ref = useRef(null);
  useEffect(() => {
    const row = ref.current?.parentElement;
    const on = row?.querySelector('[aria-current="page"]');
    if (!row || !on) return;
    const r = row.getBoundingClientRect();
    const a = on.getBoundingClientRect();
    if (a.right > r.right) row.scrollLeft += a.right - r.right + 16;
    else if (a.left < r.left) row.scrollLeft -= r.left - a.left + 16;
  }, []);
  return <span ref={ref} hidden />;
}

"use client";
import { useEffect, useRef } from "react";

/** Brings the lit chip into view in the sideways-scrolling row on arrival (an old season sits off-screen at 390px). */
export function SeasonNavScroll({ className, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const row = ref.current?.querySelector("[data-season-nav]");
    const on = row?.querySelector('[aria-current="page"]');
    if (!row || !on) return;
    const left = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    if (left > 0) row.scrollLeft = left;
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

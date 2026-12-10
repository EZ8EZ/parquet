"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * D223: counts each page a person opens, once per path change, with no cookie of its own and
 * nothing stored on the device. Skipped for automated browsers (navigator.webdriver: the e2e
 * suite, headless crawlers) and for anyone whose browser asks not to be tracked (Global
 * Privacy Control or Do Not Track). Sends the path and whether the app runs from the home
 * screen; the server adds the team cookie it already has. See app/api/hit/route.js.
 */
// The last path sent and when: a re-mount or React's development double effect is not a second view.
let last = { path: null, at: 0 };

export function PageBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || typeof navigator === "undefined" || typeof navigator.sendBeacon !== "function") return;
    if (navigator.webdriver || navigator.globalPrivacyControl === true || navigator.doNotTrack === "1") return;
    const now = Date.now();
    if (last.path === pathname && now - last.at < 2000) return;
    last = { path: pathname, at: now };
    const standalone = window.matchMedia?.("(display-mode: standalone)").matches === true || navigator.standalone === true;
    try {
      navigator.sendBeacon("/api/hit", new Blob([JSON.stringify({ p: pathname, s: standalone })], { type: "text/plain" }));
    } catch {
      // a beacon that cannot be sent is a view not counted, nothing more
    }
  }, [pathname]);
  return null;
}

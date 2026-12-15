/**
 * D242: count one thing a person did (client side). Same beacon and the same opt-outs as the page
 * count (components/PageBeacon.jsx): skipped for automated browsers and for Global Privacy Control or
 * Do Not Track. kind must be one of lib/usage/activity.js EVENT_KINDS; the server drops anything else.
 */
export function track(kind, detail) {
  if (typeof navigator === "undefined" || typeof navigator.sendBeacon !== "function") return;
  if (navigator.webdriver || navigator.globalPrivacyControl === true || navigator.doNotTrack === "1") return;
  try {
    navigator.sendBeacon("/api/hit", new Blob([JSON.stringify(detail ? { e: kind, d: String(detail) } : { e: kind })], { type: "text/plain" }));
  } catch {
    // an event that cannot be sent is not counted, nothing more
  }
}

/**
 * FOCUS MODE: share the lock-or-hold helper with friends without the rest of the app.
 *
 * When the deployment sets PARQUET_FULL_ACCESS_PASSWORD, a visitor without the access
 * cookie sees only the public pages (lib/publicPages.js: Lock or Hold, EZ Bets, Numbers,
 * the team picker and the claim link); every other page sends them to the team picker
 * (/teams?next=...), whose password field opens the rest (D188). The right password sets
 * an httpOnly cookie holding an HMAC of the password, so changing the password locks
 * everyone out again. Without the variable nothing changes (the whole app is open, as
 * before). Dependency-free and edge-safe: proxy.js runs it on every page request.
 */
import { OPEN_PATHS } from "../publicPages.js";
import { ENTRY_PATH, NEXT_PARAM } from "./entry.js";

export const FULL_ACCESS_COOKIE = "parquet_full";
export const FULL_ACCESS_ENV = "PARQUET_FULL_ACCESS_PASSWORD";
export const FULL_ACCESS_MAX_AGE = 60 * 60 * 24 * 180; // 180 days
// D188: "view as public". A full-access visitor can preview the public view without losing the
// password: this cookie sits beside the full-access one, and while it is set the proxy and the
// menu treat the visitor as public. Clearing it brings full access back with no re-entry.
export const PREVIEW_COOKIE = "parquet_preview";

// pages a focused visitor may open (exact, or the prefix followed by "/"); one list, lib/publicPages.js
const FOCUS_OPEN = OPEN_PATHS;

/** The configured password, or null when focus mode is off. */
export function focusPassword(env = process.env) {
  const v = env?.[FULL_ACCESS_ENV];
  return typeof v === "string" && v.length > 0 ? v : null;
}

/** Whether a focused visitor may open this page. */
export function isFocusOpen(pathname) {
  const p = String(pathname || "/");
  return FOCUS_OPEN.some((o) => (o === "/" ? p === "/" : p === o || p.startsWith(`${o}/`)));
}

/** Hex HMAC-SHA256 of a fixed message under the password (Web Crypto: edge and node). */
export async function accessToken(password) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode("parquet-full-access-v1"));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time comparison of two strings of hex. */
export function sameToken(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** True when focus mode is off, or the cookie carries the current password's token. */
export async function hasFullAccess(cookieValue, env = process.env) {
  const pw = focusPassword(env);
  if (!pw) return true;
  if (!cookieValue) return false;
  return sameToken(cookieValue, await accessToken(pw));
}

/** True when a preview cookie value asks for the public view. */
export function isPreviewOn(cookieValue) {
  return cookieValue === "1";
}

/**
 * The view a request gets: `full` (the password's view, Beta included), `locked` (the public
 * view the proxy enforces) and `preview` (full access kept, public view shown). Previewing
 * only means something when focus mode is on; without the password variable everyone is full.
 */
export async function accessView(fullCookie, previewCookie, env = process.env) {
  const on = focusPassword(env) != null;
  const hasFull = await hasFullAccess(fullCookie, env);
  const preview = on && hasFull && isPreviewOn(previewCookie);
  return { full: hasFull && !preview, locked: !hasFull || preview, preview, canPreview: on && hasFull };
}

/**
 * Where to send a focused visitor who asked for `pathname`: the team picker, whose password
 * field opens it (D188), with the page kept as ?next=. The picker is open to everyone, so
 * this never loops with the picker redirect for a browser with no team.
 */
export function unlockTarget(pathname, search = "") {
  const next = `${pathname}${search || ""}`;
  return `${ENTRY_PATH}?${NEXT_PARAM}=${encodeURIComponent(next)}`;
}

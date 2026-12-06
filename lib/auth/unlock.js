"use server";
import { cookies } from "next/headers";
import { FULL_ACCESS_COOKIE, FULL_ACCESS_MAX_AGE, accessToken, focusPassword, sameToken } from "./focus.js";

/**
 * The password check, called by the team picker (components/TeamPicker.jsx, D188) before it
 * saves the team: the right password sets the full-access cookie (an HMAC of the password,
 * httpOnly) and answers `{ ok: true }`; a wrong or empty one sets nothing and answers
 * `{ ok: false }`, so the picker can say so inline and still save the team.
 * Compared as tokens in constant time, so the password itself is never echoed or stored.
 * With focus mode off there is nothing to unlock: `{ ok: true, off: true }`.
 */
export async function unlockWithPassword(password) {
  const pw = focusPassword();
  if (!pw) return { ok: true, off: true };
  const given = typeof password === "string" ? password : "";
  if (!given) return { ok: false };
  const [want, got] = await Promise.all([accessToken(pw), accessToken(given)]);
  if (!sameToken(want, got)) return { ok: false };
  (await cookies()).set(FULL_ACCESS_COOKIE, want, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: FULL_ACCESS_MAX_AGE });
  return { ok: true };
}

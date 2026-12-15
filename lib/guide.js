/**
 * THE HOW-TO GUIDE (D191): a few cards on how Lock or Hold works and how to lock, then one for the
 * other public pages. Opens once after a visitor picks a team and again from the menu or the
 * header's "?". Concise by rule (docs/DESIGN.md principle 6): a title and one line each; the card's
 * drawing shows the control it names. The "Also here" card names the public pages from
 * lib/publicPages.js; the Beta card is added only for a visitor with full access.
 */
import { PUBLIC_PAGES } from "./publicPages.js";

/** Set once the guide has opened by itself; while it is set the guide opens only when asked. */
export const GUIDE_COOKIE = "parquet_guide";

/** The event the header's "?" sends; the guide (in the menu) listens. */
export const GUIDE_EVENT = "parquet:guide";

/**
 * The cards, Lock or Hold first and mostly (owner: "focus the guide on the lock or hold mechanism",
 * "note how they will lock the players"). Locking happens in the Sleeper app; Parquet only advises,
 * and Sleeper's API does not show locks (D168), so the guide says how to tell Parquet (D141).
 */
const LOCK_STEPS = [
  { id: "lockin", href: "/", title: "How lock-in works", line: "Each slot keeps one score a week. After a game, lock that score in, or hold and play on for a better one." },
  { id: "call", href: "/", title: "Lock or Hold", line: "Lock when the score beats what his games left are worth. Decide by 5 minutes before his next tip." },
  { id: "sleeper", href: "/", title: "Lock in Sleeper", line: "You lock players in the Sleeper app. Parquet advises; it cannot lock for you." },
  { id: "mark", href: "/", title: "Tell Parquet", line: "Sleeper does not share locks. Tap \u201cI already locked\u2026\u201d on the call, and every number follows." },
  { id: "board", href: "/", title: "Swipe the board", line: "Up next: tonight's calls. Week: every slot. History: the model graded against your calls. Swipe to switch." },
  { id: "whatif", href: "/", title: "What if", line: "Lock players or type scores on either side, or tap a preset, to see the win chance move first." },
  { id: "win", href: "/", title: "Win chance", line: "The big number is each team's projected finish; banked, under it, is already safe." },
];

/** Paths the guide never opens on by itself (no team picked yet there). */
const NO_AUTO = ["/teams", "/claim"];

/**
 * The cards in order: Lock or Hold's seven, one for the other public pages and your team, then Beta
 * with full access.
 * @param {{ full?: boolean }} [o]
 */
export function guideSteps({ full = false } = {}) {
  const others = PUBLIC_PAGES.filter((p) => p.href !== "/").map((p) => p.label);
  const list = others.length > 1 ? `${others.slice(0, -1).join(", ")} and ${others.at(-1)}` : others.join("");
  const more = { id: "more", href: "/teams", title: "Also here", line: `${list}, in the menu: the chip top right. Switch team or reopen this there.` };
  const steps = [...LOCK_STEPS, more];
  if (full) steps.push({ id: "beta", href: "/beta", title: "Beta", line: "EZ Bets, Max PF, Trades, Lock Lab and the older pages, in the menu's Beta row." });
  return steps;
}

/** Whether the guide opens by itself here: a team is picked, it never opened before, not on the picker. */
export function shouldAutoOpen({ hasTeam, seen, pathname }) {
  if (!hasTeam || seen) return false;
  const path = String(pathname ?? "/").split(/[?#]/)[0] || "/";
  return !NO_AUTO.some((p) => path === p || path.startsWith(`${p}/`));
}

/** Read the guide cookie from a document.cookie string. */
export function guideSeen(cookieString) {
  return String(cookieString ?? "")
    .split(";")
    .some((c) => c.trim().startsWith(`${GUIDE_COOKIE}=`));
}

"use client";
import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { assumeFromSearch, assumeHref } from "@/lib/lockin/assumeView";
import { SAVED_ASSUME_COOKIE, encodeSaved, weekEndMs } from "@/lib/lockin/savedAssume";
import { shareFor } from "@/lib/lockin/shareLock";
import { track } from "@/lib/usage/track";

// D141: lock and play-on marks stay until changed (lib/lockin/savedAssume.js); the team is the
// one the viewer picked (the parquet_roster cookie, readable by design)
function rememberMarks(list) {
  try {
    const roster = /(?:^|;\s*)parquet_roster=(\d+)/.exec(document.cookie)?.[1];
    const value = roster ? encodeSaved(roster, list) : null;
    document.cookie = value
      ? `${SAVED_ASSUME_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=${Math.ceil((weekEndMs() - Date.now()) / 1000)}; samesite=lax`
      : `${SAVED_ASSUME_COOKIE}=; path=/; max-age=0; samesite=lax`;
  } catch {
    // cookies blocked: the what-if still works for this visit
  }
}

/**
 * D195: a plain lock mark (no typed score) is what the Sleeper app shows, so it is shared with
 * every viewer; another choice for that slot clears it. Fire and forget: the viewer's own mark
 * already drives their board, and with no database the server answers shared: false.
 */
export function shareMark(side, slot, prev, next) {
  const state = shareFor(prev, next);
  if (!state) return;
  try {
    const rosterId = /(?:^|;\s*)parquet_roster=(\d+)/.exec(document.cookie)?.[1];
    if (!rosterId) return;
    track("lock_mark", state);
    fetch("/api/lockin/locks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rosterId: Number(rosterId), side, slot, state }), keepalive: true }).catch(() => {});
  } catch {
    // sharing is a bonus; the mark itself still works
  }
}

/** Replace the page's ?assume= in place (scroll kept): { go(list), pending, list }. */
export function useAssumeNav() {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, start] = useTransition();
  const go = (list) => {
    rememberMarks(list);
    start(() => router.replace(assumeHref(pathname, search?.toString() ?? "", list), { scroll: false }));
  };
  return { go, pending, list: assumeFromSearch(search?.toString() ?? "") };
}

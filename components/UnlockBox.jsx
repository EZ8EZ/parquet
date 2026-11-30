import { Lock } from "lucide-react";
import { unlockAction } from "@/lib/auth/unlock";

/**
 * Focus mode's door, at the bottom of the lock page (D153): the password opens the rest of
 * Parquet. A wrong password comes back here (?unlock=wrong) instead of to /unlock.
 */
export function UnlockBox({ wrong = false, back = "/lockin" }) {
  return (
    <form action={unlockAction} id="unlock" className="mt-8 scroll-mt-20 border-t border-border pt-4" data-unlock-box>
      <input type="hidden" name="next" value="/" />
      <input type="hidden" name="back" value={back} />
      <label htmlFor="unlock-box-password" className="block text-meta text-secondary">
        Password for the rest of Parquet
      </label>
      <div className="mt-1.5 flex gap-2">
        <input id="unlock-box-password" name="password" type="password" autoComplete="current-password" required aria-invalid={wrong ? "true" : undefined} className="min-h-11 min-w-0 flex-1 rounded-control bg-surface px-3 text-body text-ink outline-1 outline-border-strong focus-visible:outline-2 focus-visible:outline-accent" />
        <button type="submit" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-control bg-elevated px-4 text-note font-semibold text-ink transition-colors hover:bg-border-strong">
          <Lock size={15} aria-hidden="true" />
          Unlock
        </button>
      </div>
      {wrong && (
        <p role="alert" className="mt-1.5 text-meta text-warn">
          That password did not work.
        </p>
      )}
    </form>
  );
}

import Link from "next/link";
import { ChevronRight, ExternalLink } from "lucide-react";
import { DigestBeacon } from "@/components/DigestBeacon";
import { UnlockBox } from "@/components/UnlockBox";
import { loadDigest } from "@/lib/digest";
import { isFocusLocked } from "@/lib/auth/focusServer";
import { Chip, PageHeader } from "@/components/ui";
import { LockDeskBoard } from "@/components/lockin/LockDeskBoard";
import { RefreshControl } from "@/components/lockin/RefreshControl";
import { getLeagueHistory } from "@/lib/history";
import { isFixtureDesk, loadLockDesk, replayAllowed } from "@/lib/lockin/source";
import { boardHeader, winPctOf } from "@/lib/lockin/view";
import { teamIdentity } from "@/lib/lockin/matchupView";
import { keepAssume, keptAssume } from "@/lib/lockin/assumeView";
import { savedAssumeFor } from "@/lib/lockin/savedAssumeServer";
import { sleeperTeamUrl } from "@/lib/sleeperLinks";

export const dynamic = "force-dynamic";
export const metadata = { title: "Lock or Hold" };

const one = (v) => (Array.isArray(v) ? v[0] : v) ?? null;

export default async function LockInPage({ searchParams }) {
  const sp = await searchParams;
  // Through the corpus so an unknown team cookie bounces to the picker (lib/history.js).
  const h = await getLeagueHistory();
  const rosterId = h.me.rosterId;
  if (rosterId == null) {
    return (
      <>
        <PageHeader title="Lock or Hold" />
        <p className="text-body text-muted">
          <Link href="/teams" className="font-semibold text-accent-text underline">
            Pick a team
          </Link>{" "}
          to see its week.
        </p>
      </>
    );
  }
  const replay = replayAllowed() ? one(sp.at) : null;
  // the viewer's what-if lock states (?assume=m3L,t5O); without one in the URL, the marks
  // they kept (D141)
  const assumeInUrl = typeof sp?.assume === "string" ? sp.assume : Array.isArray(sp?.assume) ? sp.assume.join(",") : null;
  const assumeParam = assumeInUrl ?? (await savedAssumeFor(rosterId));
  const [desk, digest, focusLocked] = await Promise.all([loadLockDesk({ rosterId, replay, players: h.players, assumeParam }), loadDigest(h), isFocusLocked()]);
  const hd = boardHeader(desk);
  const sleeperHref = sleeperTeamUrl(h.currentLeague?.leagueId, rosterId);
  const fullHref = keepAssume(replay ? `/lockin?at=${encodeURIComponent(replay)}` : "/lockin", keptAssume(desk));
  return (
    <>
      {/* D156: one small line (the week and as-of time); refresh is in the menu, the title is for screen readers */}
      <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <h1 className="sr-only">Lock or Hold</h1>
        <p className="figure text-meta text-secondary">
          {[hd.kicker, hd.asOf ? `as of ${hd.asOf}` : null].filter(Boolean).join(" · ")}
          {hd.live && <span aria-label="live" className="ml-1.5 inline-block size-1.5 rounded-full bg-negative align-middle" />}
        </p>
        {isFixtureDesk(desk) && <Chip size="sm">Sample week, invented players</Chip>}
        {/* D170: a companion, one tap from where the lock is actually made */}
        {sleeperHref && !isFixtureDesk(desk) && (
          <a href={sleeperHref} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-full bg-surface px-2.5 text-meta font-semibold text-ink transition-colors hover:bg-surface-2" data-open-sleeper>
            Open Sleeper
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        )}
        <RefreshControl inMenu asOf={desk.generatedAt} asOfText={hd.asOf} winPct={winPctOf(desk)} live={hd.live} updating={hd.updating} disabled={!!replay || isFixtureDesk(desk)} />
      </div>
      <LockDeskBoard
        rosterId={rosterId}
        desk={desk}
        mode="full"
        open={one(sp.open)}
        tab={one(sp.tab)}
        fullHref={fullHref}
        replay={replay}
        methodOpen={one(sp.method) === "open"}
        me={teamIdentity(h, rosterId)}
        them={desk.opponent ? teamIdentity(h, desk.opponent.rosterId) : null}
      />
      {/* D144: this page is This Week now; Home's two links come with it (not in focus mode) */}
      <DigestBeacon metrics={digest.nextMetrics} />
      {!focusLocked && (
        <nav aria-label="Also this week" className="mt-4 flex flex-wrap gap-x-5">
          <Link href="/lab/pulse" className="inline-flex min-h-11 items-center gap-0.5 text-note font-semibold text-accent-text">
            What moved in the league
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
          <Link href={`/managers/${rosterId}`} className="inline-flex min-h-11 items-center gap-0.5 text-note font-semibold text-accent-text">
            Your dossier
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </nav>
      )}
      {/* D153: focus mode's password lives here, at the bottom of the lock page */}
      {focusLocked && <UnlockBox wrong={one(sp.unlock) === "wrong"} />}
    </>
  );
}

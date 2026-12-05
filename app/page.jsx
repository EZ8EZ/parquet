import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { getLeagueHistory } from "@/lib/history";
import { getPrincipals } from "@/lib/principals";
import { loadDigest } from "@/lib/digest";
import { currentFormByRoster } from "@/lib/roster";
import { ordinal } from "@/lib/derive/describe";
import { actionQueue } from "@/lib/actions";
import { loadSlotPreview, weekContext } from "@/lib/week/load";
import { replayAllowed } from "@/lib/lockin/source";
import { Chip, List, ListRow, PageHeader } from "@/components/ui";
import { DigestBeacon } from "@/components/DigestBeacon";
import { ActionQueue } from "@/components/ActionQueue";
import { RosterCrunchPanel } from "@/components/RosterCrunchPanel";
import { HomeWeek } from "@/components/week/HomeWeek";
import { SlotPreview } from "@/components/week/SlotPreview";
import { isFocusLocked } from "@/lib/auth/focusServer";
import { savedAssumeFor } from "@/lib/lockin/savedAssumeServer";
import LockInPage from "./lockin/page";

export const dynamic = "force-dynamic";

export default async function ThisWeekPage({ searchParams }) {
  const sp = await searchParams;
  const at = sp?.at;
  // the viewer's what-if lock states (?assume=m3L,t5O), checked against the board in
  // loadLockDesk; without one in the URL, the marks they kept (D141, below)
  const assumeInUrl = typeof sp?.assume === "string" ? sp.assume : Array.isArray(sp?.assume) ? sp.assume.join(",") : null;
  const replay = replayAllowed() && typeof at === "string" ? at : null;
  // focus mode (lib/auth/focus.js): a visitor without the password sees only the lock-in pages
  const focusLocked = await isFocusLocked();
  const h = await getLeagueHistory();
  const rosterId = h.me.rosterId;
  const ctx = weekContext(h);
  // D144: in season, This Week is the lock-or-hold page (one screen for everyone; the two said
  // the same thing); the offseason keeps this page. D169: rendered here, not redirected: the
  // redirect cost a full round trip (0.8-1.3 s in production) before the board even started.
  if (!ctx.offseason && rosterId != null && !replay) return <LockInPage searchParams={searchParams} />;
  const assumeParam = assumeInUrl ?? (await savedAssumeFor(rosterId));
  const [principals, forms, digest, preview] = await Promise.all([
    getPrincipals(h),
    currentFormByRoster(h),
    loadDigest(h),
    ctx.offseason || rosterId == null || replay ? null : loadSlotPreview(h, rosterId),
  ]);
  const form = forms.get(rosterId);
  const actions = actionQueue(h, rosterId, principals);
  const teamName = h.me.teamName ?? h.me.displayName;
  const season = h.currentLeague.season;

  const inWeek = !ctx.offseason && rosterId != null;
  return (
    <div>
      {!inWeek && <PageHeader
        kicker={teamName}
        title={ctx.offseason ? `${season} offseason` : "This week"}
        aside={
          form ? (
            <Link href="/league" className="flex min-h-11 flex-col items-end justify-center text-right">
              <span className="figure text-lede font-bold text-ink">
                {form.wins}-{form.losses}
              </span>
              <span className="figure text-meta text-secondary">
                {ordinal(form.rank)} of {form.teams}
                {form.isLive ? "" : `, ${form.season} final`}
              </span>
            </Link>
          ) : null
        }
        below={
          h.provider === "fixture" ? (
            <Chip tone="warn" icon={AlertTriangle} className="mt-2">
              Demo data, not your league
            </Chip>
          ) : null
        }
      />}

      {ctx.offseason ? (
        <>
          <RosterCrunchPanel h={h} rosterId={rosterId} className="mb-3" />
          <List>
            <li>
              <ListRow
                href={`/drafts/${season}`}
                title={h.completedDraftSeasons?.has?.(season) ? `The ${season} draft is done: see the class` : `The ${season} draft has not run yet`}
                meta="Rookie draft"
              />
            </li>
          </List>
        </>
      ) : rosterId != null ? (
        <Suspense fallback={<SlotPreview preview={preview} />}>
          <HomeWeek h={h} rosterId={rosterId} replay={replay} assumeParam={assumeParam} record={form ? `${form.wins}-${form.losses}` : null} focusLocked={focusLocked} />
        </Suspense>
      ) : null}

      {/* In season, To do and the deadline list live on the Team tab (/roster). */}
      {ctx.offseason && <ActionQueue items={actions} compact className="mt-4" />}
      <DigestBeacon metrics={digest.nextMetrics} />

      {!focusLocked && <nav aria-label="Also this week" className="mt-4 flex flex-wrap gap-x-5">
        <Link href="/lab/pulse" className="inline-flex min-h-11 items-center gap-0.5 text-note font-semibold text-accent-text">
          What moved in the league
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
        {rosterId != null && (
          <Link href={`/managers/${rosterId}`} className="inline-flex min-h-11 items-center gap-0.5 text-note font-semibold text-accent-text">
            Your dossier
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        )}
      </nav>}
    </div>
  );
}

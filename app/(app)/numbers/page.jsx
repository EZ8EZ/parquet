/**
 * LOCK LAB (D220; was Numbers, D166, D167, public since D188): the stats Sleeper can't show, for the
 * league's stats nerds. Sleeper ranks by average; lock-in scores the one game you keep, so spread
 * is worth points and the rankings disagree. The page leads with that (a scatter of Sleeper's
 * average against lock value), a stat card behind every player, and a leaders board for each of
 * our own stats (lib/numbers/view.js labView). The full board in tiers (Lock Value, D167) stays at
 * ?all=1 and its filters. Weeks Ahead is cut (D220). The data is rebuilt every morning
 * (.github/workflows/numbers.yml, lib/numbers/load.js), so the page computes nothing heavy itself.
 */
import Link from "@/components/ui/Link";
import { ChevronLeft, ChevronRight, FlaskConical } from "lucide-react";
import { Chip, Disclosure, PageHeader } from "@/components/ui";
import { Onward } from "@/components/Onward";
import { LockLab } from "@/components/numbers/LockLab";
import { LockValueTool } from "@/components/numbers/NumbersTools";
import { loadNumbers } from "@/lib/numbers/load";
import { LAB_MIN_GP, LAB_RELEVANT, LAB_STATS, POSITIONS, SORTS, asOfLabel, labView, lockValueRows } from "@/lib/numbers/view";
import { readLensRosterId } from "@/lib/auth/server";

export const metadata = { title: "Lock Lab" };

const one = (v) => (Array.isArray(v) ? v[0] : v) ?? null;

export default async function LockLabPage({ searchParams }) {
  const sp = await searchParams;
  const [d, lens] = await Promise.all([loadNumbers(), readLensRosterId().catch(() => null)]);
  const me = d.teams.some((t) => t.rosterId === Number(lens)) ? Number(lens) : null;
  const query = {
    sort: SORTS[one(sp.sort)] ? one(sp.sort) : "week",
    pos: POSITIONS.includes(one(sp.pos)) ? one(sp.pos) : null,
    mine: me != null && one(sp.mine) === "1" ? "1" : null,
    all: "1",
  };
  // the full board: asked for, or reached through one of its own sorts or filters
  const full = one(sp.all) === "1" || one(sp.sort) != null || query.pos != null || query.mine != null;
  const header = (
    <PageHeader
      kicker={d.league}
      title="Lock Lab"
      subtitle={`The stats Sleeper can't show. Built ${asOfLabel(d)}.`}
      action={
        <Chip tone="info" icon={FlaskConical}>
          Beta
        </Chip>
      }
    />
  );
  if (full) {
    return (
      <div>
        {header}
        <Link href="/numbers" className="-ml-1 mb-1 inline-flex min-h-11 items-center gap-1 text-note font-semibold text-accent-text">
          <ChevronLeft size={18} aria-hidden="true" />
          Lock Lab
        </Link>
        <h2 className="text-lede font-bold text-ink">The full board, in tiers</h2>
        <LockValueTool v={lockValueRows(d, { sort: query.sort, pos: query.pos, rosterId: query.mine ? me : null, limit: query.mine ? 30 : 100 })} query={query} me={me} />
        <Onward from="/numbers" />
      </div>
    );
  }
  const lab = labView(d, me);
  return (
    <div>
      {header}
      <LockLab lab={lab} stats={LAB_STATS} />
      <Link href="/numbers?all=1" className="mt-4 flex min-h-12 items-center justify-between rounded-card bg-surface px-4 text-note font-semibold text-ink transition-colors hover:bg-surface-2" data-lab-full>
        The full board: every player in tiers, every sort
        <ChevronRight size={18} aria-hidden="true" className="text-muted" />
      </Link>
      <Disclosure summary="How each stat is figured" className="mt-4" bodyClassName="space-y-2 text-note text-secondary">
        <p>
          <span className="font-semibold text-ink">Sleeper average</span> is his season average, the number Sleeper ranks by. <span className="font-semibold text-ink">Lock value</span> is what an empty lock-in slot banks from him over a standard 3-game week if he plays them: the lock engine keeps a score only when it beats what holding is worth. It weighs recent games more (half-life 5 games, last season at half weight) and, like Sleeper&apos;s average, leaves injuries out, so the gap between the two ranks is the format and his form, not the injury report.
        </p>
        <p>
          <span className="font-semibold text-ink">Lock premium</span> is what choosing his game adds to his level over three games: the wider his spread, the more it adds. The chart plots how far each lock value sits over or under what lock-in typically banks for that average (a straight line fitted over all {lab.n} players with {LAB_MIN_GP}+ games), in points.
        </p>
        <p>
          <span className="font-semibold text-ink">Range</span> runs from his 10th- to his 90th-percentile game. <span className="font-semibold text-ink">Boom</span> and <span className="font-semibold text-ink">bust</span> count his last 30 games at least 10.5 points over or under his level, the same distance for every player. <span className="font-semibold text-ink">Bank this week</span> is lock value from the games he has left this week, at his chance of playing (ESPN return dates, else his recent run of missed games).
        </p>
        <p>Risers and lock premium leaders come from the top {LAB_RELEVANT} by lock value, fallers from the top {LAB_RELEVANT} by Sleeper average, so a bench player&apos;s jump does not lead the list. Rostered players only; rebuilt every morning.</p>
      </Disclosure>
      <Onward from="/numbers" />
    </div>
  );
}

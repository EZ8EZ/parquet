/**
 * CONSENSUS BOARD (D241, Beta): the public dynasty rankings and our own value score pooled
 * into one order (lib/rankings/consensus.js), led by where the market and our model
 * disagree most. A gap is a measurement, not a call (D6): it says which side ranks a
 * player higher and by how much, never who is right.
 *
 * Its own page rather than a section of /values: the board needs a column per source,
 * it reads three outside sites (a cold read can take seconds), and /values is the quick
 * lookup a trade check leans on. Nothing here slows /values down.
 */
import Link from "@/components/ui/Link";
import { FlaskConical } from "lucide-react";
import { getLeagueHistory } from "@/lib/history";
import { loadConsensus } from "@/lib/rankings/consensus";
import { consensusBoardView, GAP_RELEVANT_RANK, SPLIT_OFFSET, SPLIT_RATIO } from "@/lib/rankings/consensusView";
import { rosterName } from "@/lib/derive/describe";
import { Chip, Disclosure, EmptyState, List, PageHeader, SectionHeader, StatTile, Tabs } from "@/components/ui";
import { BoardRow, GapRow } from "@/components/consensus/ConsensusRows";
import { Onward } from "@/components/Onward";

export const metadata = { title: "Consensus board" };
export const dynamic = "force-dynamic";

const BOARD_LIMIT = 150;
const one = (v) => (Array.isArray(v) ? v[0] : v) ?? null;

export default async function ConsensusPage({ searchParams }) {
  const sp = await searchParams;
  const all = one(sp.all) === "1";
  const view = one(sp.view) === "board" || all ? "board" : "gaps";
  const h = await getLeagueHistory();
  const c = await loadConsensus(h);
  const owners = new Map();
  for (const r of h.rosters ?? [])
    for (const pid of r.players ?? []) owners.set(pid, { rosterId: r.rosterId, name: rosterName(h, r.rosterId) });
  const v = consensusBoardView(c, {
    players: h.players,
    owners,
    me: h.me?.rosterId ?? null,
    limit: all ? Infinity : BOARD_LIMIT,
  });
  const s = v.stats;

  const gaps = (
    <div>
      <SectionHeader className="mt-4" title="We rank higher" />
      {v.oursHigher.length ? (
        <List aria-label="Players our model ranks above the market">
          {v.oursHigher.map((r) => (
            <li key={r.playerId}>
              <GapRow row={r} />
            </li>
          ))}
        </List>
      ) : (
        <EmptyState title="No gaps this wide" />
      )}
      <SectionHeader title="The market ranks higher" />
      {v.marketHigher.length ? (
        <List aria-label="Players the market ranks above our model">
          {v.marketHigher.map((r) => (
            <li key={r.playerId}>
              <GapRow row={r} />
            </li>
          ))}
        </List>
      ) : (
        <EmptyState title="No gaps this wide" />
      )}
    </div>
  );

  const board = (
    <div className="mt-4">
      {v.board.length ? (
        <List aria-label="Consensus dynasty board">
          {v.board.map((r) => (
            <li key={r.playerId}>
              <BoardRow row={r} />
            </li>
          ))}
        </List>
      ) : (
        <EmptyState title="No board yet" />
      )}
      {!all && v.boardTotal > v.board.length && (
        <Link
          href="/consensus?view=board&all=1"
          className="mt-2 flex min-h-11 items-center justify-center rounded-card bg-surface text-note font-semibold text-accent-text"
        >
          All {v.boardTotal} ranked players
        </Link>
      )}
    </div>
  );

  return (
    <div>
      <PageHeader
        kicker="Trade"
        title="Consensus board"
        action={
          <Chip tone="info" icon={FlaskConical}>
            Beta
          </Chip>
        }
      />

      <div className="grid grid-cols-3 gap-2">
        <StatTile label="Sources" value={`${s.sourcesOk}/${s.sourcesAll}`} sub="in the pool" />
        <StatTile label="Ranked" value={s.ranked.toLocaleString("en-US")} sub="2+ sources" />
        <StatTile
          label="Matched"
          value={s.matchPct == null ? "–" : `${s.matchPct}%`}
          sub={<span className="whitespace-nowrap">n = {s.printed.toLocaleString("en-US")}</span>}
        />
      </div>

      <Tabs
        className="mt-4"
        variant="segmented"
        label="Consensus views"
        param="view"
        defaultId={view}
        items={[
          { id: "gaps", label: "Biggest gaps", content: gaps },
          { id: "board", label: "Board", content: board },
        ]}
      />

      <Disclosure className="mt-4" summary="How the consensus is built" bodyClassName="space-y-3 text-body text-muted">
        <ul className="divide-y divide-border overflow-hidden rounded-control bg-surface-2">
          {v.sources.map((src) => (
            <li key={src.id} className="px-3 py-2">
              <p className="flex flex-wrap items-baseline justify-between gap-x-2">
                <span className="font-semibold text-ink">
                  {src.url ? (
                    <a href={src.url} className="underline decoration-border-strong underline-offset-2" rel="noreferrer" target="_blank">
                      {src.label}
                    </a>
                  ) : (
                    src.label
                  )}
                </span>
                <span className="figure text-meta text-secondary">
                  {src.status === "ok" ? `${src.share ?? 0}% weight` : "not in the pool"}
                </span>
              </p>
              <p className="text-meta text-secondary">
                {src.status === "ok"
                  ? [
                      src.asOf ? `as of ${src.asOf}` : "date unknown",
                      src.id === "ours" || src.id === "sl" ? `${src.rows.toLocaleString("en-US")} players` : `${src.matched} of ${src.rows} names matched`,
                      src.note,
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : `Failed: ${src.reason}`}
              </p>
              {src.unmatched?.length > 0 && <p className="text-meta text-secondary">Unmatched: {src.unmatched.join(", ")}</p>}
              {src.ambiguous?.length > 0 && <p className="text-meta text-secondary">Two players fit, left out: {src.ambiguous.join(", ")}</p>}
            </li>
          ))}
        </ul>
        <p>
          Each list is read once a day. Every rank goes on a log scale, log(rank + 2), and each source gets an
          offset and a noise level, estimated over about ten rounds against the other sources. A player missing
          from a 400-player list counts as somewhere past 400, never as unranked. Sources that agree with the rest
          earn weight, and each loses weight as its last update ages: by a factor of e every 30 days in season, 60
          off season. Our value score gets the middle weight.
        </p>
        <p>
          The consensus rank orders players at least two sources rank. A gap compares our rank with where the
          other sources alone put him; it lists players rostered here or inside the market&apos;s top{" "}
          {GAP_RELEVANT_RANK}, and only when one rank is at least half again the other. A row is Split when its
          worst source rank plus {SPLIT_OFFSET} is at least {SPLIT_RATIO}× its best plus {SPLIT_OFFSET}: a top-5
          player some list puts outside the top 20, or a #50 one list puts at #110.
        </p>
        <p>
          Caveats. Our value score already leans on Sleeper&apos;s dynasty ADP (D116), so those two are not
          independent. FantasyPros is itself an average of a few experts. Hashtag Basketball&apos;s list is its
          default category view, not its points view; Dizzle Dynasty ranks for 9-cat and points together. Picks are
          not ranked here.
        </p>
      </Disclosure>

      <Onward from="/consensus" />
    </div>
  );
}

/**
 * TRADE TRACKER PIECES (D183, D282). Server components: a banked figure and the two method notes.
 */
import { weekSpans } from "@/lib/tradetracker/view";

/** A banked figure; the dash of a trade not counted is read as "not counted". */
export function BankedFigure({ text }) {
  if (text !== "—") return text;
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">not counted</span>
    </>
  );
}

/** How banked is counted, the season's coverage, and why Sleeper's own scores are not used. */
export function MethodNote({ data, row = null }) {
  const withCopy = data.lives.filter((l) => l.fetchedAt).map((l) => l.week);
  const without = data.finished.filter((w) => !withCopy.includes(w));
  const official = data.runs.map((r) => (r.from === r.to ? `${r.from}` : `${r.from}-${r.to}`));
  return (
    <ul className="list-disc space-y-1.5 pl-4">
      <li>
        A player&apos;s points count for the team that received him only when they were banked in one of its starter
        slots. Bench weeks and missed weeks count 0. Counting starts the week after the trade (from week 1 for a trade
        made before the season) and stops when he is traded or dropped again; a later trade gets its own row.
      </li>
      <li>
        A pick banks nothing until it becomes a player. If the team that received it made the pick, that player is
        followed from the draft; if the pick moved on first, it banks nothing for this side.
      </li>
      <li>
        Each starter&apos;s week comes from, in order: the lineup copy the app keeps during the week, when all of his
        games were over before the copy was taken; no games played that week (0); one game, or games that all scored
        the same (that score); or, when the standings give the team&apos;s exact total for a span of weeks and his is
        the only slot left unknown, that total minus the rest, kept only if it equals one of his games. Anything else
        is unknown and is never estimated.
      </li>
      <li>
        A week counts only when every player in the trade is known that week, and &ldquo;ahead by&rdquo; is over the
        counted weeks only.
        {row && row.coverage.total > 0 && ` This trade: ${row.coverage.covered} of ${row.coverage.total} weeks${row.coverage.covered ? ` (${weekSpans(row.coverage.weeks)})` : ""}.`}
      </li>
      <li>
        This season{withCopy.length ? `: lineup copies for ${weekSpans(withCopy)}` : ": no lineup copies yet"}
        {without.length ? `; none for ${weekSpans(without)}` : ""}
        {official.length ? `. Official totals from the standings cover week${official.length === 1 && !official[0].includes("-") ? "" : "s"} ${official.join(", ")}.` : "."}
      </li>
      <li>
        Sleeper&apos;s own scores for past weeks are not used. Sleeper recomputes a finished lock-in week after it ends, and
        its week scores match the official totals for few teams. Who started is read from Sleeper: it does not rewrite
        that.
      </li>
      <li>
        This page read {data.requests.length} requests{data.gaps.length ? `, ${data.gaps.length} of them failed` : ""}
        {data.logsRead ? ` (${data.logsRead} game logs)` : ""}. Finished weeks are kept for a day once read.
      </li>
    </ul>
  );
}

/** How the line is priced, and what it cannot know. */
export function PriceNote() {
  return (
    <ul className="list-disc space-y-1.5 pl-4">
      <li>A team&apos;s number is everything it got minus everything it gave. The bigger the gap, the more lopsided the trade.</li>
      <li>Every price is a player&apos;s place in Sleeper&apos;s drafts that season, on the app&apos;s value scale. Sleeper keeps one list a season, so a February trade is priced as managers drafted that autumn: a breakout since then is not in it.</li>
      <li>A pick is worth its round&apos;s going price until its draft, then the player it became.</li>
      <li>Prices since assume everyone kept what they got. A player traded on or dropped still counts for the team that got him here.</li>
      <li>Today&apos;s price leaves out age, injuries and form, because past seasons have none of those on record. It can differ from the value on other pages.</li>
      <li>This season&apos;s prices are saved once a week from 25 December 2026. Trades made before that have no price from the time.</li>
    </ul>
  );
}

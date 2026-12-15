/**
 * The consensus board's rows (D241). Server components: everything they print is
 * shaped in lib/rankings/consensusView.js. Names wrap, never clip (D111). Colour always
 * has a partner (DESIGN 4): the field's blue and our violet sit beside the words
 * "Market" and "Ours"; the "Split" chip carries its word and an icon.
 */
import { Split } from "lucide-react";
import { Chip, ListRow } from "@/components/ui";

/** "HB 9  DD 14  FP 10  SL 11  Ours 15": one token per source that ranks him. */
export function SourceTokens({ tokens, className }) {
  return (
    <span className={`mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 figure text-meta leading-snug ${className ?? ""}`}>
      {tokens.map((t) => (
        <span key={t.id} className="whitespace-nowrap">
          <abbr title={t.label} className="text-faint no-underline">
            {t.short}
          </abbr>{" "}
          <span className="text-muted">{t.rank}</span>
        </span>
      ))}
    </span>
  );
}

function metaOf(row) {
  return [row.position, row.team, row.owner ?? "Free agent"].filter(Boolean).join(" · ");
}

function YouChip({ mine }) {
  return mine ? (
    <Chip size="sm" tone="accent">
      Yours
    </Chip>
  ) : null;
}

/** A gap: the market's rank against ours, then every source. */
export function GapRow({ row }) {
  return (
    <ListRow title={row.name} badge={<YouChip mine={row.mine} />} meta={metaOf(row)} highlight={row.mine}>
      <span className="mt-1 flex flex-wrap gap-x-4 figure text-note">
        <span className="whitespace-nowrap">
          <span className="text-secondary">Market</span>{" "}
          <span className="font-bold text-info">#{row.marketRank}</span>
        </span>
        <span className="whitespace-nowrap">
          <span className="text-secondary">Ours</span>{" "}
          <span className="font-bold text-accent-text">#{row.oursRank}</span>
        </span>
      </span>
      <SourceTokens tokens={row.tokens} />
    </ListRow>
  );
}

/** A board row: consensus rank, the player, every source, and the low-high range. */
export function BoardRow({ row }) {
  return (
    <ListRow
      leading={row.rank}
      title={row.name}
      badge={
        <>
          <YouChip mine={row.mine} />
          {row.split && (
            <Chip size="sm" tone="warn" icon={Split}>
              Split
            </Chip>
          )}
        </>
      }
      meta={metaOf(row)}
      highlight={row.mine}
      value={row.low === row.high ? `${row.low}` : `${row.low}–${row.high}`}
      valueSub="range"
    >
      <SourceTokens tokens={row.tokens} />
    </ListRow>
  );
}

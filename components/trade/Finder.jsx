"use client";
/**
 * FIND A DEAL (D272). Close-priced swaps that lift my lineup this season, found on the phone from the trade
 * page's daily file (lib/trade/find.js), a team at a time so the page never locks up. A lock keeps one of my
 * players out of every idea; a team's face narrows the search to it. Each deal opens on the desk.
 */
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronRight, LockKeyhole, X } from "lucide-react";
import Link from "@/components/ui/Link";
import { Disclosure } from "@/components/ui";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { TeamAvatar } from "@/components/TeamAvatar";
import { dealsWith, reasonOf, varied } from "@/lib/trade/find";
import { shapeReader } from "@/lib/trade/shape";
import { tradeHref } from "@/lib/trade/url";
import { cn } from "@/lib/ui";

const pct = (x) => (x > 0 && x < 0.01 ? "<1" : `${Math.round(100 * x)}`);
const ids = (list) => list.map((p) => p.id);
const breathe = () => new Promise((r) => setTimeout(r, 0));

function Players({ list, tone, title, onKeep }) {
  return (
    <div className="min-w-0 flex-1">
      <p className={cn("text-meta font-semibold", tone)}>{title}</p>
      <ul>
        {list.map((p) => (
          <li key={p.id} className="flex min-h-11 items-center gap-2">
            {/* the smallest phones have room for the name or the face, not both */}
            <span className="contents max-[359px]:hidden">
              <PlayerAvatar name={p.name} team={p.team} playerId={p.id} size="sm" decorative />
            </span>
            <span className="min-w-0 flex-1 text-note font-semibold leading-tight text-ink [overflow-wrap:break-word]">{p.name}</span>
            {onKeep && (
              <button type="button" onClick={() => onKeep(p.id)} aria-label={`Keep ${p.name}`} className="press -my-1 flex size-11 shrink-0 items-center justify-center rounded-full text-faint hover:text-ink">
                <LockKeyhole size={16} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Odds({ who, dot, title }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden="true" className={cn("size-2 rounded-full", dot)} />
      <span className="text-secondary">{who}</span>
      <span className="figure font-semibold text-ink">
        {pct(title.from)}% <span aria-hidden="true">→</span>
        <span className="sr-only"> to </span> {pct(title.to)}%
      </span>
    </span>
  );
}

function Deal({ deal, team, onKeep }) {
  const href = tradeHref({ give: ids(deal.give), get: ids(deal.get), givePicks: [], getPicks: [] });
  return (
    <li className="rounded-card bg-surface p-3" data-deal>
      <Link href={href} className="press -m-1 flex min-h-12 items-center gap-2 rounded-control p-1 transition-colors hover:bg-surface-2">
        <TeamAvatar name={team.name} avatarId={team.avatarId} teamLogoUrl={team.teamLogoUrl} size="sm" className="rounded-full" />
        <span className="min-w-0 flex-1 text-body font-semibold leading-tight text-ink [overflow-wrap:anywhere]">{team.name}</span>
        <span className="shrink-0 text-right">
          <span className="figure block text-title font-extrabold leading-none text-positive">+{deal.gain.toFixed(1)}</span>
          <span className="block text-meta text-secondary">pts a week</span>
        </span>
        <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-faint" />
        <span className="sr-only">, open this deal</span>
      </Link>
      <div className="mt-2 flex gap-3">
        <Players list={deal.give} title="You send" tone="text-accent-text" onKeep={onKeep} />
        <Players list={deal.get} title="You get" tone="text-them-text" />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-control bg-surface-2 px-3 py-2 text-meta">
        <span className="text-secondary">Title</span>
        <Odds who="You" dot="bg-accent" title={deal.you.now.title} />
        <Odds who="Them" dot="bg-them" title={deal.them.now.title} />
        <span className="basis-full text-secondary">{reasonOf(deal)}</span>
      </div>
    </li>
  );
}

function useKept(me) {
  const key = `parquet_keep_${me}`;
  const [kept, setKept] = useState(null);
  useEffect(() => {
    let saved = [];
    try {
      saved = JSON.parse(localStorage.getItem(key)) ?? [];
    } catch {
      // private mode, or not ours: start with nobody kept
    }
    const t = setTimeout(() => setKept(Array.isArray(saved) ? saved.map(String) : []), 0);
    return () => clearTimeout(t);
  }, [key]);
  const change = (next) => {
    setKept(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // it still holds until the page closes
    }
  };
  return [kept, change];
}

export function Finder({ me, teams, players, shape }) {
  const asked = Number(useSearchParams().get("with"));
  const [only, setOnly] = useState(() => teams.find((t) => t.rosterId === asked)?.rosterId ?? null);
  const [kept, setKept] = useKept(me);
  const [found, setFound] = useState(null);
  const reader = useMemo(() => shapeReader(shape), [shape]);
  const key = kept && `${only}|${kept.join()}`;

  useEffect(() => {
    if (key == null) return undefined;
    let live = true;
    (async () => {
      let checked = 0;
      const deals = [];
      for (const t of teams.filter((x) => only == null || x.rosterId === only)) {
        await breathe();
        if (!live) return;
        const r = dealsWith({ reader, players, me, partner: t.rosterId, keep: new Set(kept) });
        checked += r.checked;
        deals.push(...r.deals);
      }
      setFound({ key, checked, deals: varied(deals, only == null ? {} : { team: 8 }) });
    })();
    return () => {
      live = false;
    };
  }, [key, kept, only, reader, players, me, teams]);

  const busy = !found || found.key !== key;
  const nameOf = (id) => players.find((p) => p.id === id)?.name;
  const mine = (kept ?? []).filter((id) => players.some((p) => p.id === id && p.ownerRosterId === me));
  const team = teams.find((t) => t.rosterId === only);
  return (
    <div className="space-y-3" data-finder={busy ? "looking" : "done"}>
      <ul className="grid grid-cols-7 gap-1 rounded-card bg-surface p-2" aria-label="Teams">
        {teams.map((t) => (
          <li key={t.rosterId}>
            <button
              type="button"
              aria-pressed={only === t.rosterId}
              onClick={() => setOnly(only === t.rosterId ? null : t.rosterId)}
              title={t.name}
              className={cn("press flex min-h-11 w-full items-center justify-center rounded-full transition-opacity hover:bg-surface-2", only != null && only !== t.rosterId && "opacity-40")}
            >
              <TeamAvatar name={t.name} avatarId={t.avatarId} teamLogoUrl={t.teamLogoUrl} size="md" className={cn("rounded-full", only === t.rosterId && "ring-2 ring-them")} />
              <span className="sr-only">Only {t.name}</span>
            </button>
          </li>
        ))}
      </ul>
      {mine.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Players you keep">
          {mine.map((id) => (
            <li key={id}>
              <button type="button" onClick={() => setKept(kept.filter((k) => k !== id))} aria-label={`${nameOf(id)}, offer again`} className="press flex min-h-11 items-center gap-1.5 rounded-full bg-accent-wash px-3 text-note font-semibold text-accent-text">
                <LockKeyhole size={14} aria-hidden="true" />
                {nameOf(id)}
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="figure min-h-5 text-meta text-secondary" role="status">
        {busy ? "Trying every swap…" : `${found.deals.length === 0 ? "No deal" : `Best ${found.deals.length}`} of ${found.checked.toLocaleString("en-US")} swaps${team ? ` with ${team.name}` : ""}`}
      </p>
      {found && found.deals.length > 0 && (
        <ol className={cn("space-y-3 transition-opacity", busy && "opacity-50")}>
          {found.deals.map((d) => (
            <Deal key={[...ids(d.give), "for", ...ids(d.get)].join()} deal={d} team={teams.find((t) => t.rosterId === d.partner)} onKeep={(id) => setKept([...new Set([...kept, id])])} />
          ))}
        </ol>
      )}
      {!busy && found.deals.length === 0 && <p className="rounded-card bg-surface p-4 text-note text-muted">Nothing close on price adds a point a week here.</p>}
      <Disclosure summary="How these are found">
        <p>
          Every swap of one or two players a side where neither team gets more than 55% of the value, that adds at least a point a week to your lineup this season, and where the other team gets younger or gains too. Listed by what it adds to your title chance less what it costs theirs.
        </p>
        <p className="mt-1">
          Tried on 2022 to 2025, 1,335 swaps picked by these rules, biggest gain first, said 6.0 points a week and brought 6.8; 83 in 100 went up. The other lineup lost about as much, so expect to be asked why. For later seasons the same search did no better than a coin flip, so it looks at this one only.
        </p>
        <p className="mt-1">Prices are draft prices: a manager whose player has broken out will want more. Picks are left out, because the model counts a pick as its round&apos;s average.</p>
      </Disclosure>
    </div>
  );
}

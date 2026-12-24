"use client";
/**
 * THE TRADE DESK (D269). The deal on top, and under it what the deal does, redrawn on every tap: each
 * lineup's points a week now and for three more seasons, title odds, the price, and the message to send.
 *
 * The deal lives in the address bar (lib/trade/url.js, ids only), so a link opens it on anyone's phone,
 * read from their side. `history.replaceState`, not `router.replace`: the page prices the whole league on
 * every render. The projection runs here, on the phone (lib/trade/shape.js), and never on the server.
 */
import { Suspense, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Copy, Link2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui";
import Link from "@/components/ui/Link";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { TeamAvatar } from "@/components/TeamAvatar";
import { OpenInSleeper } from "@/components/OpenInSleeper";
import { AssetPicker } from "./AssetPicker";
import { Bets } from "./Bets";
import { Offers } from "./Offers";
import { PriceCard } from "./PriceCard";
import { ShapeChart } from "./ShapeChart";
import { cleanDeal, offerText, seasonLabels, seatDeal } from "@/lib/trade/desk";
import { shapeReader } from "@/lib/trade/shape";
import { parseTradeParams, tradeQueryString } from "@/lib/trade/url";
import { sleeperTradeUrl } from "@/lib/sleeperLinks";
import { cn, fmtValue } from "@/lib/ui";

const LISTS = { give: { player: "give", pick: "givePicks" }, get: { player: "get", pick: "getPicks" } };
const ids = (list) => list.map((a) => a.id);

function Asset({ asset, weekPoints, topSix, onRemove }) {
  const name = asset.name ?? asset.label;
  return (
    <li className="flex min-h-12 items-center gap-2">
      {asset.name && <PlayerAvatar name={asset.name} team={asset.team} playerId={asset.id} size="sm" decorative />}
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold leading-tight text-ink">{name}</span>
        {asset.name && (
          <span className="figure block text-meta text-secondary">
            {[asset.position, asset.age && Math.floor(asset.age), weekPoints > 0 && `${Math.round(weekPoints)} pts a week`].filter(Boolean).join(" · ")}
          </span>
        )}
        {topSix != null && <span className="figure block text-meta text-secondary">{Math.min(99, Math.max(1, Math.round(topSix * 100)))}% to land in the top 6</span>}
      </span>
      <span className="figure shrink-0 text-note text-muted">
        <span className="sr-only">Price </span>
        {fmtValue(asset.value)}
      </span>
      <button type="button" onClick={onRemove} aria-label={`Remove ${name}`} className="-mr-3 flex size-11 shrink-0 items-center justify-center rounded-full text-faint hover:text-ink">
        <X size={16} aria-hidden="true" />
      </button>
    </li>
  );
}

function Side({ title, tone, assets, weekPoints, topSix, onAdd, onRemove }) {
  return (
    <section aria-label={title} className="py-1.5">
      <div className="flex items-center justify-between">
        <h2 className={cn("text-body font-semibold", tone)}>{title}</h2>
        <Button variant="secondary" size="sm" onClick={onAdd} aria-label={`Add to ${title}`}>
          <Plus size={16} aria-hidden="true" /> Add
        </Button>
      </div>
      {assets.length > 0 && (
        <ul>
          {assets.map((a) => (
            <Asset key={a.id} asset={a} weekPoints={weekPoints(a.id)} topSix={topSix(a.id)} onRemove={() => onRemove(a)} />
          ))}
        </ul>
      )}
    </section>
  );
}

function CopyButton({ text, label, icon: Icon, className, ...rest }) {
  const [copied, setCopied] = useState(false);
  const copy = () => navigator.clipboard?.writeText(text()).then(() => setCopied(true), () => {});
  const Shown = copied ? Check : Icon;
  return (
    <Button onClick={copy} aria-live="polite" className={cn("whitespace-nowrap", className)} {...rest}>
      <Shown size={16} aria-hidden="true" />
      {copied ? "Copied" : label}
    </Button>
  );
}

function Message({ text, href }) {
  return (
    <section aria-label="Message to send" className="rounded-card bg-surface p-4">
      <p className="rounded-control bg-surface-2 p-3 text-body text-ink">{text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <CopyButton text={() => text} label="Copy message" icon={Copy} className="flex-1" />
        <CopyButton text={() => window.location.href} label="Link" icon={Link2} variant="secondary" aria-label="Copy a link to this deal" />
        <OpenInSleeper href={href} label="Open Sleeper" className="flex-1 whitespace-nowrap" />
      </div>
    </section>
  );
}

export function TradeDesk({ me, teams, players, picks, shape, season, leagueId, consensus, trades, offers }) {
  const params = useSearchParams();
  const [opened] = useState(() => {
    const p = parseTradeParams(params);
    const find = (pool, list) => list.map((id) => pool.find((a) => a.id === id)).filter(Boolean);
    const found = { give: find(players, p.give), get: find(players, p.get), givePicks: find(picks, p.givePicks), getPicks: find(picks, p.getPicks) };
    const { give, get, givePicks, getPicks, partner } = seatDeal(cleanDeal(found), me);
    return { deal: { give, get, givePicks, getPicks }, partner, lost: Object.values(p).flat().length - Object.values(found).flat().length };
  });
  const [deal, setDeal] = useState(opened.deal);
  const [built, setBuilt] = useState(false);
  const [chosen, setChosen] = useState(opened.partner);
  const [picker, setPicker] = useState(null);
  const { left, partner: inDeal, many } = useMemo(() => seatDeal(deal, me), [deal, me]);
  const partner = inDeal ?? chosen;
  const nameOf = (id) => teams.find((t) => t.rosterId === id)?.name;
  const yours = left === me;
  const leftName = yours || left == null ? "You" : nameOf(left);
  const team = teams.find((t) => t.rosterId === partner);
  const send = [...deal.give, ...deal.givePicks];
  const get = [...deal.get, ...deal.getPicks];
  const both = send.length > 0 && get.length > 0;

  useEffect(() => {
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${tradeQueryString({ give: ids(deal.give), get: ids(deal.get), givePicks: ids(deal.givePicks), getPicks: ids(deal.getPicks) })}`);
  }, [deal]);

  const reader = useMemo(() => (shape ? shapeReader(shape) : null), [shape]);
  // null on the server and the first paint, so no lineup is ever worked out in a request
  const settled = useDeferredValue(deal, null);
  const result = useMemo(() => {
    if (!reader || !settled || !ids([...settled.give, ...settled.givePicks, ...settled.get, ...settled.getPicks]).length) return null;
    const side = (rosterId, out, into, picksOut, picksIn) =>
      reader.side({ rosterId, roster: ids(players.filter((p) => p.ownerRosterId === rosterId)), out: ids(out), into: ids(into), picksOut, picksIn });
    const { left: from, partner: other } = seatDeal(settled, me);
    return {
      you: from == null ? null : side(from, settled.give, settled.get, settled.givePicks, settled.getPicks),
      them: other == null ? null : side(other, settled.get, settled.give, settled.getPicks, settled.givePicks),
    };
  }, [reader, settled, players, me]);

  const pool = (list) => {
    const taken = new Set([...send, ...get].map((a) => a.id));
    return list.filter((a) => !taken.has(a.id) && (picker === "give" ? a.ownerRosterId === (left ?? me) : partner != null ? a.ownerRosterId === partner : a.ownerRosterId !== (left ?? me)));
  };
  const add = (kind, asset) => {
    const list = LISTS[picker][kind];
    setDeal((d) => ({ ...d, [list]: [...d[list], asset] }));
    if (picker === "get") setChosen(asset.ownerRosterId);
    setBuilt(true);
    setPicker(null);
  };
  const remove = (side) => (asset) => {
    setDeal((d) => ({ ...d, ...Object.fromEntries(Object.values(LISTS[side]).map((k) => [k, d[k].filter((a) => a.id !== asset.id)])) }));
    setBuilt(true);
  };
  const openDeal = (kept) => {
    const find = (pool, list) => list.map((id) => pool.find((a) => a.id === id));
    const found = { give: find(players, kept.give), get: find(players, kept.get), givePicks: find(picks, kept.givePicks), getPicks: find(picks, kept.getPicks) };
    return Object.values(found).flat().every(Boolean) ? () => (setDeal(found), setBuilt(false), window.scrollTo({ top: 0 })) : null;
  };
  const weekPoints = (id) => reader?.weekPoints(id) ?? null;
  const topSix = (id) => reader?.topSix(id) ?? null;
  const missing = [...deal.give, ...deal.get].find((p) => reader && reader.weekPoints(p.id) == null);
  const price = (list) => Math.round(list.reduce((s, a) => s + a.value, 0));
  const points = (side) => side?.now.points ?? null;
  // D274: what "I sent this offer" records; only your own deal, with one team
  const offer = both && yours && inDeal != null ? { deal, partnerId: inDeal, facts: { send: price(send), get: price(get), you: points(result?.you), them: points(result?.them) } } : null;

  return (
    <div className="space-y-3">
      {!team && !many && (
        <section aria-labelledby="trade-with">
          <h2 id="trade-with" className="mb-1.5 text-note font-semibold text-muted">Trade with</h2>
          <ul className="grid grid-cols-7 gap-1 rounded-card bg-surface p-2">
            {teams.map((t) => (
              <li key={t.rosterId}>
                <button type="button" onClick={() => (setChosen(t.rosterId), setPicker("get"))} title={t.name} className="flex min-h-11 w-full items-center justify-center rounded-full hover:bg-surface-2">
                  <TeamAvatar name={t.name} avatarId={t.avatarId} teamLogoUrl={t.teamLogoUrl} size="md" className="rounded-full" />
                  <span className="sr-only">Trade with {t.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {team && (
        <div className="flex min-h-11 items-center gap-2">
          <TeamAvatar name={team.name} avatarId={team.avatarId} teamLogoUrl={team.teamLogoUrl} size="sm" className="rounded-full" />
          <Link href={`/managers/${team.rosterId}`} className="flex min-h-11 min-w-0 flex-1 items-center text-body font-semibold text-ink">
            {team.name}
          </Link>
          {inDeal == null ? (
            <Button variant="ghost" size="sm" onClick={() => setChosen(null)}>Change team</Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => (setChosen(null), setDeal({ give: [], get: [], givePicks: [], getPicks: [] }))}>Clear</Button>
          )}
        </div>
      )}
      <div className="divide-y divide-border rounded-card bg-surface px-4 py-1.5">
        <Side title={yours || left == null ? "You send" : `${leftName} sends`} tone="text-accent-text" assets={send} weekPoints={weekPoints} topSix={topSix} onAdd={() => setPicker("give")} onRemove={remove("give")} />
        <Side title={yours || left == null ? "You get" : `${leftName} gets`} tone="text-them-text" assets={get} weekPoints={weekPoints} topSix={topSix} onAdd={() => setPicker("get")} onRemove={remove("get")} />
      </div>

      {(many || opened.lost > 0) && (
        <p className="rounded-card bg-surface p-4 text-note text-muted">
          {many && (left == null ? "One side mixes two teams' pieces, so there is no projection. " : `Pieces from more than two teams, so only one side is projected. `)}
          {opened.lost > 0 && `${opened.lost} ${opened.lost === 1 ? "piece" : "pieces"} of this link ${opened.lost === 1 ? "isn't" : "aren't"} in the league any more.`}
        </p>
      )}
      {result?.you && (
        <ShapeChart labels={seasonLabels(season)} you={result.you} them={result.them} youName={leftName} themName={nameOf(inDeal)} hasPicks={deal.givePicks.length + deal.getPicks.length > 0} live={reader.weeksLeft > 0} />
      )}
      {send.length + get.length > 0 && (!shape || missing) && (
        <p className="rounded-card bg-surface p-4 text-note text-muted">
          {missing ? `No projection yet for ${missing.name}.` : "No fresh projection today. Prices still work."}
        </p>
      )}
      {both && (
        <>
          <PriceCard deal={deal} title={yours || left == null ? "Share of the value you get" : `Share of the value ${leftName} gets`} consensus={consensus} partnerName={team?.name} partnerTrades={trades[partner] ?? 0} />
          {yours && <Message key={offerText(deal)} text={offerText(deal)} href={sleeperTradeUrl(leagueId)} />}
          <Bets deal={deal} built={built} />
        </>
      )}
      <Suspense fallback={null}>
        <Offers promise={offers} current={offer} nameOf={nameOf} openDeal={openDeal} />
      </Suspense>
      {picker && (
        <AssetPicker
          title={picker === "give" ? "You send" : team ? `From ${team.name}` : "You get"}
          players={pool(players)}
          picks={pool(picks)}
          showOwner={picker === "get" && !team}
          onPick={add}
          onClose={() => setPicker(null)}
        />
      )}
    </div>
  );
}

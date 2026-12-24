"use client";
/**
 * OFFERS YOU'VE SENT (D274): one tap to record the deal on the desk as sent, one more when they answer.
 * Accepted trades are public on Sleeper; the refusals recorded here are the half nobody else has.
 */
import { use, useState } from "react";
import { Send, X } from "lucide-react";
import { Button, Disclosure } from "@/components/ui";
import { offerDeal, offerIds, offerKey, pieces, sortOffers } from "@/lib/trade/offerList";
import { cn } from "@/lib/ui";

const ANSWERS = [
  { id: "yes", label: "Accepted", tone: "text-positive" },
  { id: "counter", label: "Countered", tone: "text-warn" },
  { id: "no", label: "Declined", tone: "text-negative" },
];
const day = (at) => new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });

async function send(method, body) {
  const res = await fetch("/api/offers", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

function Offer({ offer, name, busy, onOpen, onAnswer, onRemove }) {
  const answer = ANSWERS.find((a) => a.id === offer.answer);
  const Text = onOpen ? "button" : "div";
  return (
    <li className="py-3" data-offer>
      <div className="flex items-start gap-2">
        <Text {...(onOpen && { type: "button", onClick: onOpen })} className="min-w-0 flex-1 text-left">
          <span className="block text-body font-semibold leading-tight text-ink">
            <span className="text-accent-text">{pieces(offer.deal, "give")}</span> for <span className="text-them-text">{pieces(offer.deal, "get")}</span>
          </span>
          <span className="mt-0.5 block text-meta text-secondary">{name} · {day(offer.at)}</span>
        </Text>
        {!answer && (
          <button type="button" disabled={busy} onClick={onRemove} aria-label={`Remove the offer to ${name}`} className="-mr-3 -mt-2.5 flex size-11 shrink-0 items-center justify-center rounded-full text-faint hover:text-ink">
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {answer ? (
        <div className="flex items-center justify-between">
          <span className={cn("text-note font-semibold", answer.tone)}>{answer.label}</span>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => onAnswer(null)} className="-mr-3">Change</Button>
        </div>
      ) : (
        <div role="group" aria-label={`What ${name} said`} className="mt-2 grid grid-cols-3 gap-1.5">
          {ANSWERS.map((a) => (
            <Button key={a.id} variant="secondary" size="sm" disabled={busy} onClick={() => onAnswer(a.id)} className="whitespace-nowrap px-1">
              {a.label}
            </Button>
          ))}
        </div>
      )}
    </li>
  );
}

/**
 * `current` is the deal on the desk when it can be recorded, else null. `openDeal(ids)` gives a function that
 * puts a deal back on the desk, or null when a piece of it has left the league.
 */
export function Offers({ promise, current, nameOf, openDeal }) {
  const saved = use(promise);
  const [offers, setOffers] = useState(saved ?? []);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { waiting, answered, accepted } = sortOffers(offers);
  const sent = current && waiting.some((o) => offerKey(o.deal) === offerKey(current.deal));

  const run = async (work) => {
    setBusy(true);
    setFailed(false);
    try {
      await work();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };
  const record = () =>
    run(async () => {
      const { offer } = await send("POST", { ...current, deal: offerDeal(current.deal) });
      setOffers((l) => [offer, ...l]);
    });
  const row = (o) => (
    <Offer
      key={o.id}
      offer={o}
      name={nameOf(o.partnerId) ?? "Former team"}
      busy={busy}
      onOpen={o.answer ? null : openDeal(offerIds(o.deal))}
      onAnswer={(answer) =>
        run(async () => {
          await send("PATCH", { id: o.id, answer });
          setOffers((l) => l.map((x) => (x.id === o.id ? { ...x, answer } : x)));
        })
      }
      onRemove={() =>
        run(async () => {
          await send("DELETE", { id: o.id });
          setOffers((l) => l.filter((x) => x.id !== o.id));
        })
      }
    />
  );
  if (!current && offers.length === 0) return saved === null ? <p className="px-1 text-note text-muted">Your sent offers can&apos;t be read right now.</p> : null;
  return (
    <section aria-label="Offers you've sent" className="rounded-card bg-surface p-4">
      <h2 className="text-lede font-semibold text-ink">Offers you&apos;ve sent</h2>
      {current && !sent && (
        <Button block variant="secondary" disabled={busy} onClick={record} className="mt-3">
          <Send size={16} aria-hidden="true" /> I sent this offer
        </Button>
      )}
      <p role="status" className={cn("text-note text-negative", failed && "mt-2")}>{failed && "That didn't save. Try again."}</p>
      {waiting.length > 0 && <ul className="divide-y divide-border">{waiting.map(row)}</ul>}
      {answered.length > 0 && (
        <Disclosure summary={`${accepted} of ${answered.length} accepted`}>
          <ul className="divide-y divide-border">{answered.map(row)}</ul>
        </Disclosure>
      )}
    </section>
  );
}

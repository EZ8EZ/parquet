import { Disclosure } from "@/components/ui";
import { MATCHUP } from "@/lib/lockin/matchup";
import { signedPts } from "@/lib/lockin/view";

const pp = (x) => `${Math.round(x * 1000) / 10}%`;

function Eq({ children }) {
  return <code className="block overflow-x-auto rounded-control bg-bg px-2.5 py-1.5 font-mono text-micro leading-5 text-ink">{children}</code>;
}

/**
 * "How these numbers are made": short and mathematical, one screen. Figures come from
 * MODEL_INFO and LEAN_RECORD; the opponent and calibration figures are D132, D137, D142 and D152.
 */
export function MethodNote({ model, record, open = false }) {
  const c = model.calibration;
  const p = model.params;
  return (
    // a hairline under the tabs: the method is page-wide, not part of the open tab's notes above it
    <div id="lockin-method" className="mt-4 scroll-mt-20 border-t border-border pt-2">
      <Disclosure summary="How these numbers are made" open={open} bodyClassName="space-y-3">
        <div>
          <p className="font-semibold text-ink">Next game</p>
          <Eq>{`Y ~ μ + w·(shape − mean(shape)),  μ = EWMA(fp; h=${p.halfLife})`}</Eq>
          <p className="mt-1">
            shape = his last {p.shapeGames} games (league&apos;s under {p.minShapeGames}), w = {p.widen}. R² {model.fit.r2}, σ<sub>resid</sub> {model.fit.residualSd}, n={model.fit.n.toLocaleString("en-US")}; 8-in-10 range covers {pp(c.insideRange10to90)}.
          </p>
        </div>
        <div>
          <p className="font-semibold text-ink">Plays?</p>
          <Eq>{"p_g = σ(β·[logit q, logit rate, b2b, missed₁, missed₃/₅])"}</Eq>
        </div>
        <div>
          <p className="font-semibold text-ink">Lock rule (optimal stopping)</p>
          <Eq>{"H₀(y)=y,  H_j(y) = q·max(y, r_j) + (1−q)·max(y, H_{j−1}(0)),  r_j = E[H_{j−1}(Y)]"}</Eq>
          <p className="mt-1">Hold value with k games left: p·r_k + (1−p)·H_{"{k−1}"}(0). The lean takes the lineup-wide version: a max-weight assignment of every open slot, lock vs hold; confidence = |Δ|/σ (&lt;0.25 marginal, &lt;0.75 moderate).</p>
          <p className="mt-1">Using the spot: a bench player worth starting can tip first. Then lock iff x ≥ E[what the spot finishes with if x is given up]; the deadline is the first tip whose passing costs real value.</p>
        </div>
        <div>
          <p className="font-semibold text-ink">Win chance</p>
          <Eq>{`P(win) = P(T_you > T_opp) + ½·P(T_you = T_opp),  N = ${MATCHUP.sims.toLocaleString("en-US")} seeded draws`}</Eq>
          <p className="mt-1">Each unlocked slot is a chain: keep x iff x ≥ C, C = E[slot&apos;s continuation] (his later games or the bench player assigned). The opponent&apos;s unknown scores follow the same chain, with no lock share and no per-slot shift: counting this league&apos;s share (w = 0.319, n=14,959) made his projected total less accurate on 2022-2025. Brier 0.148 (n=5,125 decision points): rough in the middle.</p>
        </div>
        <div>
          <p className="font-semibold text-ink">20 ways a hold could end</p>
          <Eq>{"e_i = F⁻¹((i − ½)/20),  i = 1…20,  F = the slot's final score if x is let go"}</Eq>
          <p className="mt-1">F follows the lock rule through his games left and whoever takes the slot after him; its mean is &quot;if held&quot;. Rough: endings given a 30 to 40% chance came in 28% of the time (n=12,511).</p>
        </div>
        <p className="text-meta text-secondary">
          Backtest of the lean: {signedPts(record.gainPerTeamWeek)} pts/team-week vs {record.comparedWith} [{signedPts(record.interval95[0])}, {signedPts(record.interval95[1])}], n={record.n}: no measurable gain. Opponent history, matchup and teammate effects stay out of every number (no measurable signal).
        </p>
      </Disclosure>
    </div>
  );
}

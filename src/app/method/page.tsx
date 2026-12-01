import Link from "next/link";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";
import { FEEDS } from "@/config/feeds";
import { explorerAddress } from "@/config/brand";

export const metadata = pageMeta({ path: "/method", title: "Method: the margin math | Nomaro", description: "Formulas, units and rounding of Nomaro's margin simulator, the liquidation estimate, and the seal and reveal rules of NomaroSketchSeal." });

const F = ({ children }: { children: React.ReactNode }) => (
  <pre className="card mono" style={{ padding: 14, fontSize: 13, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
    {children}
  </pre>
);

export default function Method() {
  return (
    <>
      <PageHead label="Method" title="The margin math, line by line" lead="One linear perpetual position, the formulas the simulator runs, and where the model stops. The same integer arithmetic runs in your browser and in NomaroMarginMath on chain." />
      <div className="frame pad" style={{ display: "grid", gap: 30, paddingBottom: 90, maxWidth: 900 }}>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Inputs</h2>
          <p className="small">Side (long or short), entry price P0, position size N in USD at entry (notional), initial margin M, fee rate f per side, funding F paid over the hold as a share of N (negative when received), maintenance rate m. Fees, funding and m are your inputs; fees and funding default to 0.</p>
        </section>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">At a price P</h2>
          <F>{`PnL          = side × N × (P − P0) / P0          side = +1 long, −1 short
exit value   = N × P / P0
fees         = N × f + exit value × f
funding      = N × F
margin left  = M + PnL − fees − funding
of margin    = PnL / M
maintenance  = exit value × m
liquidated   = margin left ≤ maintenance`}</F>
          <p className="small">The order&apos;s example: long, N = $1,000, M = $100, P = P0 × 0.97 gives PnL = 1,000 × (−0.03) = −$30, which is −30 % of the margin, $70 left before fees and funding.</p>
        </section>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Approximate liquidation price</h2>
          <F>{`long:  P_liq = P0 × (N − M + N×f + N×F) / (N × (1 − f − m))
short: P_liq = P0 × (N + M − N×f − N×F) / (N × (1 + f + m))`}</F>
          <p className="small">Where margin left meets maintenance, counting the exit fee. A long whose margin covers the whole position has no liquidation price above zero. Venues use a mark price, tiered rates and their own engine, so treat this as an estimate.</p>
        </section>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Units and rounding</h2>
          <p className="small">Prices carry 8 decimals, USD amounts 6 decimals, rates are parts per million. Every division truncates toward zero, in the browser (BigInt) and on chain (Solidity), so both give the same integers. The simulator&apos;s &quot;Check against contract&quot; tab compares all eleven output fields for nine prices in one call.</p>
        </section>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">What the model leaves out</h2>
          <ul className="small" style={{ display: "grid", gap: 6, paddingLeft: 18, listStyle: "disc" }}>
            <li>The path of the price: the simulator checks one price at a time, not whether a wick touched liquidation on the way.</li>
            <li>Mark vs last price, funding schedules, fee tiers, slippage and partial liquidations.</li>
            <li>Any venue. No perpetual venue on Robinhood Chain is assumed; real trading is a Concept.</li>
          </ul>
        </section>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Seal and reveal (NomaroSketchSeal)</h2>
          <F>{`commitment = keccak256(abi.encode(TAG, chainId, contract, sealer, sketch, salt))
seal(commitment, feed, checkAt)        checkAt between now + 1 hour and now + 365 days
reveal(id, sketch, salt, roundId)      from checkAt until checkAt + 30 days
  roundId must be the FIRST round of the sealed feed with updatedAt >= checkAt
  (its round has updatedAt >= checkAt, the round before it has updatedAt < checkAt)`}</F>
          <p className="small">The contract recomputes the outcome at that round&apos;s price and stores it with the event. A seal that is not revealed in time lapses and stays counted against its sealer. No funds, no owner, no admin, no upgrade.</p>
        </section>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Reference feeds</h2>
          <ul className="small" style={{ display: "grid", gap: 4 }}>
            {FEEDS.map((f) => (
              <li key={f.feed}>
                {f.description} ·{" "}
                <a className="mono" href={explorerAddress(f.feed)} target="_blank" rel="noreferrer">
                  {f.feed}
                </a>
              </li>
            ))}
          </ul>
          <p className="tiny">
            Simulation results are not future results. Not financial advice. <Link href="/cockpit">Open the simulator</Link>.
          </p>
        </section>
      </div>
    </>
  );
}

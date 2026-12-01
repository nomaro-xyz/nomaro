import Link from "next/link";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";
import { FEEDS } from "@/config/feeds";
import { explorerAddress } from "@/config/brand";

export const metadata = pageMeta({ path: "/method", title: "Method: the margin math | Nomaro", description: "How Nomaro turns an order into venue integers, the pre-trade margin preview, the venue's liquidation rule, and the seal and reveal rules of NomaroSketchSeal." });

const F = ({ children }: { children: React.ReactNode }) => (
  <pre className="card mono" style={{ padding: 14, fontSize: 13, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
    {children}
  </pre>
);

export default function Method() {
  return (
    <>
      <PageHead label="Method" title="The margin math, line by line" lead="How an order becomes the venue's integers, the formulas of the pre-trade preview, and where the model stops. The preview's integer arithmetic runs in your browser and in NomaroMarginMath on chain." />
      <div className="frame pad" style={{ display: "grid", gap: 30, paddingBottom: 90, maxWidth: 900 }}>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">From the ticket to a signed order</h2>
          <F>{`BaseAmount = size × 10^size_decimals        rounded down (never more than typed)
Price      = price × 10^price_decimals       limit: buy rounds down, sell rounds up
market     = worst price mark × (1 ± slippage), IOC, rounded inside the slippage
max leverage = 10000 / min_initial_margin_fraction
leverage L  -> initial margin fraction ceil(10000 / L), never below the market minimum`}</F>
          <p className="small">
            size_decimals, price_decimals, minimum size and minimum order value come from the venue&apos;s orderBookDetails for each market. The cockpit shows the exact integers before
            you confirm. The transaction is signed in your browser by the venue&apos;s official signer (lighter-go v1.0.13 WebAssembly, hash-pinned) and posted to the venue.
          </p>
        </section>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Liquidation by the venue&apos;s rule</h2>
          <F>{`Account value = collateral + Σ (mark_i − entry_i) × position_i
Maintenance   = Σ |position_i| × mark_i × maintenance_fraction_i
liquidation price of position i, others held at their marks:
P = (entry_i × pos_i − K) / (pos_i − |pos_i| × m_i)
K = collateral + Σ_other (mark − entry) × pos − Σ_other |pos| × mark × m`}</F>
          <p className="small">
            This is the venue&apos;s published rule (partial liquidation starts when account value falls below the maintenance requirement). On 1 Dec 2026 it reproduced the venue&apos;s own
            liquidation_price within 1 % on live multi-position accounts (unit test with that snapshot). With an open position, the venue&apos;s number is shown and is the one that counts.
          </p>
        </section>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Preview inputs</h2>
          <p className="small">Side (long or short), entry price P0 (your limit price, or the mark for a market order), position size N in USD at entry (size × P0), initial margin M = N / leverage, the venue&apos;s taker fee f per side and maintenance fraction m for the market. Funding F is 0 in the preview; the venue charges it hourly.</p>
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
          <h2 className="h3">Single-position estimate (preview curve)</h2>
          <F>{`long:  P_liq = P0 × (N − M + N×f + N×F) / (N × (1 − f − m))
short: P_liq = P0 × (N + M − N×f − N×F) / (N × (1 + f + m))`}</F>
          <p className="small">Used for the curve and the ladder: where margin left meets maintenance for this position alone, counting the exit fee. The readout above the gauge uses the venue&apos;s rule with your real account instead.</p>
        </section>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Units and rounding</h2>
          <p className="small">Prices carry 8 decimals, USD amounts 6 decimals, rates are parts per million. Every division truncates toward zero, in the browser (BigInt) and on chain (Solidity), so both give the same integers. The cockpit&apos;s &quot;Check against contract&quot; tab compares all eleven output fields for nine prices in one call.</p>
        </section>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">What the model leaves out</h2>
          <ul className="small" style={{ display: "grid", gap: 6, paddingLeft: 18, listStyle: "disc" }}>
            <li>The path of the price: the preview checks one price at a time, not whether a wick touched liquidation on the way.</li>
            <li>Funding accrual, fills against the book (slippage beyond the worst price is refused by the venue), pending orders and partial liquidations.</li>
            <li>Anything the venue changes: its parameters are read live, and its own numbers win.</li>
          </ul>
        </section>
        <section className="rv" style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Optional: seal a trade plan (NomaroSketchSeal)</h2>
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
            Previews are not future results. Perpetual futures can lose your whole margin. Not financial advice. <Link href="/cockpit">Open the cockpit</Link>.
          </p>
        </section>
      </div>
    </>
  );
}

import Link from "next/link";
import { BRAND } from "@/config/brand";
import { sealLive } from "@/config/contracts";
import { outcomeAt, priceAfterMove, type Sketch } from "@/lib/margin/math";
import { pct, usd, usdSigned } from "@/lib/margin/units";
import { FAQ } from "@/lib/faq";
import { faqLd } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { Ink } from "@/components/site/Motion";
import { HeroSurface } from "@/components/home/HeroSurface";
import { HeroDemo } from "@/components/home/HeroDemo";
import { LiveStats } from "@/components/home/LiveStats";
import { ArrowRight, CheckIcon, PlusIcon } from "@/components/site/Icons";

const words = (t: string, start = 0) =>
  t.split(" ").map((w, i) => (
    <span key={i} className="hero-word" style={{ ["--i" as string]: i + start }}>
      {w}&nbsp;
    </span>
  ));

// The comparison table: the same -3 % move on a $1,000 position with different margins (computed, not quoted).
const ROWS = [500, 200, 100, 50].map((m) => {
  const s: Sketch = { isLong: true, entryPrice: 2000_00000000n, notional: 1000_000000n, margin: BigInt(m) * 1_000000n, maintPpm: 5000n, feePpm: 0n, fundingPpm: 0n };
  const o = outcomeAt(s, priceAfterMove(s.entryPrice, -300n));
  const liqMove = o.hasLiqPrice ? ((Number(o.liqPrice) - Number(s.entryPrice)) / Number(s.entryPrice)) * 100 : null;
  return { m, lev: 1000 / m, o, liqMove };
});

const statement = "Price moved 3 %. Your margin moved 30 %.";

export default function Home() {
  return (
    <>
      <JsonLd data={faqLd(FAQ)} />
      <section className="hero">
        <div className="frame pad" style={{ paddingTop: 96, position: "relative", zIndex: 1 }}>
          <div style={{ display: "flex", gap: 40, alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap" }}>
            <div style={{ maxWidth: 680 }}>
              <h1 className="h1">
                <span style={{ display: "block" }}>{words(BRAND.slogan)}</span>
                <span className="dim" style={{ display: "block" }}>
                  {words(BRAND.tagline, 7)}
                </span>
              </h1>
              <p className="lead hero-late" style={{ marginTop: 18, maxWidth: 560 }}>
                Pick a market on Lighter, the perp venue live on {BRAND.chainName}, drag the price and read what it does to your margin before you send: profit or loss, its
                share of the margin, what is left and where the venue&apos;s rule puts liquidation. Orders are signed in your browser and go straight to the venue.
              </p>
              <div className="hero-late" style={{ display: "flex", gap: 10, marginTop: 26, flexWrap: "wrap" }}>
                <Link href="/cockpit" className="btn white" data-testid="hero-cta">
                  Open the cockpit <ArrowRight size={14} />
                </Link>
                <Link href="/method" className="btn dark">
                  How the math works
                </Link>
              </div>
            </div>
            <HeroDemo />
          </div>
        </div>
        <div className="glow" aria-hidden="true" />
        <HeroSurface />
      </section>
      <div className="band" />
      <section className="frame" style={{ marginTop: 0 }}>
        <div className="stats rv">
          <LiveStats />
        </div>
      </section>

      <section className="frame pad" style={{ paddingTop: 110, paddingBottom: 40, textAlign: "center" }}>
        <span className="pill-label rv">Features</span>
        <h2 className="h2" style={{ marginTop: 14 }}>
          <Ink text="Read the margin before you trade" />
        </h2>
        <div className="grid2" style={{ gap: 16, marginTop: 40, textAlign: "left" }}>
          <Feature k="Margin, not price" t="Read a move as a share of your margin" d="A 3 % move sounds small. On a $1,000 position with $100 margin it is $30, or 30 % of the margin. The gauge shows what is left as you drag." visual={<GaugeVisual />} />
          <Feature k="Shrink and compare" t="Two sizes, same move, side by side" d="Halve the position and watch the loss share halve with it. The comparison uses the same price and the same margin, so only size changes." visual={<BarsVisual />} />
          <Feature k="Your keys, your venue" t="Orders go from your browser to the venue" d="Your wallet registers a trading key on the venue; the key stays in this browser. Orders are signed here and posted straight to Lighter. Nomaro's server never sees a key, a signature or an order." visual={<LogVisual />} />
          <Feature k="Sealed before, revealed after" t="A trade plan you cannot rewrite later" d="Optional: seal a hash of a trade plan before a check time. After it, reveal once and the contract settles it at the first Chainlink round of the feed you named." visual={<StampVisual />} />
        </div>
      </section>

      <section className="frame pad" style={{ padding: "90px 0" }}>
        <p className="h2 statement">
          {statement.split(" ").map((w, i) => (
            <span key={i} className={`w ${w.includes("30") || w === "margin" ? "hot" : w.includes("3") ? "warm" : ""}`}>
              {w}{" "}
            </span>
          ))}
        </p>
      </section>

      <section className="streaks">
        <div className="frame pad" style={{ paddingTop: 70, paddingBottom: 90, textAlign: "center", position: "relative" }}>
          <span className="pill-label rv">What a 3 % move does</span>
          <h2 className="h2" style={{ marginTop: 14 }}>
            <Ink text="Same move, different margin" />
          </h2>
          <div className="card tablecard rv" style={{ maxWidth: 820, margin: "40px auto 0", padding: 22, textAlign: "left" }}>
            <h3 className="h4">Long $1,000 position, price down 3 %</h3>
            <p className="tiny" style={{ marginTop: 4 }}>Computed with Nomaro&apos;s preview math; maintenance rate 0.5 %, fees and funding 0. An illustration, not a quote from the venue.</p>
            <div className="scrollx" style={{ marginTop: 14 }}>
              <table className="tbl" data-testid="home-table">
                <thead className="thead">
                  <tr>
                    <th>Margin</th>
                    <th className="r">Leverage</th>
                    <th className="r">PnL</th>
                    <th className="r">Of margin</th>
                    <th className="r">Margin left</th>
                    <th className="r">Liquidation ≈</th>
                  </tr>
                </thead>
                <tbody className="rowrise">
                  {ROWS.map((r) => (
                    <tr key={r.m} className={r.m === 100 ? "on" : ""}>
                      <td className={r.m === 100 ? "mint" : ""}>{usd(BigInt(r.m) * 1_000000n, 0)}</td>
                      <td className="r">{r.lev}x</td>
                      <td className="r bad">{usdSigned(r.o.pnl)}</td>
                      <td className={`r ${r.m === 100 ? "mint" : "bad"}`}>{pct(r.o.pnlOfMarginPpm, 1, true)}</td>
                      <td className="r">{r.o.liquidated ? "liquidated" : usd(r.o.equity)}</td>
                      <td className="r">{r.liqMove === null ? "none" : `${r.liqMove.toFixed(2)} %`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="glowcard" style={{ maxWidth: 380, margin: "22px auto 0", padding: 16, textAlign: "center" }} data-testid="example-card">
              <span className="pill-label">The example</span>
              <div className="grid2" style={{ marginTop: 12 }}>
                <div>
                  <div className="tiny">PnL</div>
                  <div className="readout lg mint">−$30</div>
                </div>
                <div>
                  <div className="tiny">Of initial margin</div>
                  <div className="readout lg mint">−30 %</div>
                </div>
              </div>
              <p className="tiny" style={{ marginTop: 8 }}>Before fees and funding. Results at a hypothetical price are not future results.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="frame pad" style={{ paddingTop: 70, paddingBottom: 90 }}>
        <div className="grid2" style={{ gap: 40, alignItems: "center" }}>
          <RingVisual />
          <div className="rv">
            <span className="pill-label">Highlights</span>
            <h2 className="h3" style={{ marginTop: 12 }}>
              What runs today, and what does not
            </h2>
            <div className="card rowrise" style={{ marginTop: 18, padding: 6 }}>
              {[
                ["Trading on Lighter", "Live markets, mark, index and funding from the venue; market and limit orders, leverage up to each market's maximum, reduce-only, cancel, close. Signed in your browser, executed by the venue.", true],
                ["Your account from the venue", "Collateral, positions, entry, unrealized PnL, the venue's liquidation price and open orders, read with your own key.", true],
                ["Pre-trade preview", "Drag the price before you send: PnL, share of margin, margin left, liquidation by the venue's published rule; move table and shrink compare.", true],
                ["Contract cross-check", "Your browser asks the contract's own margin math and compares every field.", true],
                ["Seal a trade plan", sealLive() ? "Optional commit-reveal on NomaroSketchSeal, live on Robinhood Chain and checked byte for byte against this build." : "Optional commit-reveal on NomaroSketchSeal.", true],
                ["Deposits and withdrawals", "Not in Nomaro. Funds stay on the venue; deposit and withdraw on Lighter's own app.", false],
                ["Token features", "Concept until built. Trading never needs the token.", false],
              ].map(([t, d, ok]) => (
                <div key={String(t)} style={{ display: "flex", gap: 12, padding: "12px 14px", borderTop: "1px solid var(--line)" }}>
                  <span className={ok ? "good" : "faint"} style={{ paddingTop: 2 }}>
                    {ok ? <CheckIcon size={15} /> : <PlusIcon size={15} />}
                  </span>
                  <div>
                    <div style={{ fontWeight: 500 }}>
                      {t} {ok ? null : <span className="badge concept">{t === "Token features" ? "Concept" : "On the venue"}</span>}
                    </div>
                    <div className="small">{d}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="frame pad faq" style={{ paddingBottom: 90 }}>
        <span className="pill-label rv">Questions</span>
        <h2 className="h2" style={{ marginTop: 12, marginBottom: 18 }}>
          <Ink text="Before you trade" />
        </h2>
        {FAQ.map((f) => (
          <details key={f.q}>
            <summary>
              {f.q}
              <span className="plus">
                <PlusIcon size={16} />
              </span>
            </summary>
            <div>{f.a}</div>
          </details>
        ))}
      </section>

      <section className="cta">
        <div className="glow" aria-hidden="true" />
        <svg className="arcs" viewBox="0 0 980 980" aria-hidden="true">
          <g className="r1">
            <circle cx="490" cy="490" r="300" fill="none" stroke="rgb(225 255 102 / 0.25)" strokeDasharray="2 10" />
            <circle cx="490" cy="490" r="420" fill="none" stroke="rgb(255 255 255 / 0.08)" />
          </g>
          <g className="r2">
            <circle cx="490" cy="490" r="360" fill="none" stroke="rgb(204 255 0 / 0.3)" strokeDasharray="60 18" />
          </g>
        </svg>
        <div style={{ position: "relative" }}>
          <h2 className="h2">Read it before you size it.</h2>
          <p className="lead" style={{ marginTop: 10 }}>
            The preview needs no wallet. Trading needs your wallet and a funded Lighter account.
          </p>
          <div style={{ marginTop: 22, display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/cockpit" className="btn white">
              Open the cockpit
            </Link>
            <Link href="/privacy" className="btn dark">
              What leaves the page
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function Feature({ k, t, d, visual }: { k: string; t: string; d: string; visual: React.ReactNode }) {
  return (
    <div className="card rv" style={{ padding: 22, display: "grid", gap: 10 }}>
      <span className="tiny" style={{ letterSpacing: "0.1em", textTransform: "uppercase" }}>
        {k}
      </span>
      <h3 className="h4">{t}</h3>
      <p className="small">{d}</p>
      <div style={{ marginTop: 8, borderRadius: 10, background: "radial-gradient(80% 90% at 50% 100%, rgb(204 255 0 / 0.18), #0b0d11)", border: "1px solid var(--line)", height: 170, display: "grid", placeItems: "center", overflow: "hidden" }}>
        {visual}
      </div>
    </div>
  );
}

function GaugeVisual() {
  return (
    <svg viewBox="0 0 200 120" width="210" aria-hidden="true">
      <path d="M20,100 A80,80 0 0 1 180,100" stroke="rgb(255 255 255 / 0.1)" strokeWidth="12" fill="none" />
      <path d="M20,100 A80,80 0 0 1 124,24" stroke="#ccff00" strokeWidth="12" fill="none" className="draw" style={{ ["--len" as string]: 170 }} />
      <line x1="100" y1="100" x2="62" y2="48" stroke="#eef1f0" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="100" cy="100" r="6" fill="#16171b" stroke="#ccff00" strokeWidth="2" />
      <text x="100" y="118" textAnchor="middle" fontSize="12" fill="#e2eac4">
        70 % of margin left
      </text>
    </svg>
  );
}

function BarsVisual() {
  return (
    <div style={{ width: "80%", display: "grid", gap: 14 }}>
      {[
        ["$1,000 size", 30],
        ["$500 size", 15],
      ].map(([l, v], i) => (
        <div key={l} style={{ display: "grid", gap: 6 }}>
          <div className="tiny" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>{l}</span>
            <span className="bad">−{v} % of margin</span>
          </div>
          <div className="bar" style={{ height: 10 }}>
            <i className="bad fillbar" style={{ width: `${Number(v) * 2.5}%`, ["--d" as string]: `${i * 150}ms` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function LogVisual() {
  return (
    <div className="mono tiny" style={{ width: "84%", display: "grid", gap: 6 }}>
      {[
        ["GET", "venue /orderBookDetails", "no body"],
        ["GET", "venue /account", "your index"],
        ["POST", "venue /sendTx", "signed order"],
      ].map(([m, u, b]) => (
        <div key={u} style={{ display: "flex", justifyContent: "space-between", gap: 8, borderBottom: "1px solid var(--line)", paddingBottom: 5 }}>
          <span className="faint">{m}</span>
          <span style={{ flex: 1 }}>{u}</span>
          <span className="faint">{b}</span>
        </div>
      ))}
      <div className="good" style={{ marginTop: 4 }}>
        keys sent to this site: 0
      </div>
    </div>
  );
}

function StampVisual() {
  return (
    <div style={{ position: "relative", display: "grid", placeItems: "center" }}>
      <div className="mono tiny faint" style={{ wordBreak: "break-all", width: 230, textAlign: "center", transform: "translateY(-34px)" }}>
        keccak256(sketch, salt, sealer)
        <br />
        0x8bfb…b2f2
      </div>
      <div className="stamp" style={{ position: "absolute", top: 18, border: "2px solid #e1ff66", color: "#e1ff66", borderRadius: 8, padding: "4px 12px", fontWeight: 700, letterSpacing: "0.12em", transform: "rotate(-4deg)", background: "rgb(9 11 15 / 0.7)" }}>
        SEALED
      </div>
    </div>
  );
}

function RingVisual() {
  return (
    <div className="rv" style={{ display: "grid", placeItems: "center" }} aria-hidden="true">
      <svg viewBox="0 0 400 400" width="100%" style={{ maxWidth: 400 }}>
        <defs>
          <radialGradient id="rg" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#ccff00" stopOpacity="0.25" />
            <stop offset="1" stopColor="#ccff00" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="200" cy="200" r="190" fill="url(#rg)" />
        <g className="spin-slow">
          <circle cx="200" cy="200" r="170" fill="none" stroke="#e1ff66" strokeOpacity="0.5" strokeDasharray="1 9" strokeWidth="3" />
        </g>
        <g className="spin-rev">
          <circle cx="200" cy="200" r="140" fill="none" stroke="rgb(255 255 255 / 0.25)" strokeWidth="10" strokeDasharray="160 40 60 40" />
        </g>
        <circle cx="200" cy="200" r="104" fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="18" />
        <path d="M110,230 A95,95 0 0 1 290,230" fill="none" stroke="#ccff00" strokeWidth="6" strokeLinecap="round" />
        <line x1="200" y1="200" x2="150" y2="140" stroke="#eef1f0" strokeWidth="4" strokeLinecap="round" />
        <circle cx="200" cy="200" r="14" fill="#16171b" stroke="#e2eac4" strokeWidth="3" />
      </svg>
    </div>
  );
}

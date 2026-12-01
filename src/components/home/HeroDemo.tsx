"use client";

import { useEffect, useState } from "react";
import { outcomeAt, priceAfterMove, type Sketch } from "@/lib/margin/math";
import { pct, usdSigned, usd } from "@/lib/margin/units";
import { Gauge } from "@/components/cockpit/Instruments";

/*
 * The order's example, live: long $1,000 with $100 margin. The move sweeps 0 -> -3 % -> 0 (7 s loop) and every number is
 * computed by the same margin math the cockpit uses. Stops at -3 % under reduced motion or on hover/focus.
 */
const EX: Sketch = { isLong: true, entryPrice: 2000_00000000n, notional: 1000_000000n, margin: 100_000000n, maintPpm: 0n, feePpm: 0n, fundingPpm: 0n };

export function HeroDemo() {
  const [bps, setBps] = useState(-300);
  const [hold, setHold] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || hold) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (document.visibilityState === "hidden") return;
      const k = ((t - t0) / 7000) % 1;
      setBps(Math.round(-300 * (0.5 - 0.5 * Math.cos(k * 2 * Math.PI))));
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hold]);
  const o = outcomeAt(EX, priceAfterMove(EX.entryPrice, BigInt(bps)));
  return (
    <div className="glowcard hero-late" style={{ padding: 18, display: "grid", gap: 12, maxWidth: 380 }} onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} data-testid="hero-demo">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span className="pill-label">Example · simulation</span>
        <span className="tiny">long {usd(EX.notional, 0)} · margin {usd(EX.margin, 0)}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div>
          <div className="cell-label">Price move</div>
          <div className={`readout lg ${bps < 0 ? "bad" : ""}`}>{(bps / 100).toFixed(2)} %</div>
        </div>
        <div>
          <div className="cell-label">PnL</div>
          <div className={`readout lg ${o.pnl < 0n ? "bad" : ""}`}>{usdSigned(o.pnl)}</div>
        </div>
        <div>
          <div className="cell-label">Of margin</div>
          <div className={`readout lg ${o.pnl < 0n ? "bad" : ""}`} data-testid="hero-pct">
            {pct(o.pnlOfMarginPpm, 1, true)}
          </div>
        </div>
        <div style={{ display: "grid", justifyItems: "center" }}>
          <Gauge equityPpm={o.equityOfMarginPpm} liquidated={o.liquidated} size={130} testid="hero-gauge" />
        </div>
      </div>
      <p className="tiny">A 3 % move against a 10x position takes 30 % of the margin, before fees and funding.</p>
    </div>
  );
}

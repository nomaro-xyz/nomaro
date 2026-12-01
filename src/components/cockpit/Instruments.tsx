"use client";

import { outcomeAt, type Sketch } from "@/lib/margin/math";
import { formatFixed, price as fmtPrice, usd } from "@/lib/margin/units";

/* The cockpit's drawn instruments: PnL curve (in the chart's place), margin gauge, margin ladder (in the order book's place). */

const W = 800;
const H = 300;
const PADR = 86;
const PADT = 18;
const PADB = 26;

/** Profit/loss across a price range, with entry, liquidation and the slider's price. All points come from outcomeAt(). */
export function PnlCurve({ sketch, price, rangeBps, testid = "pnl-curve" }: { sketch: Sketch; price: bigint; rangeBps: number; testid?: string }) {
  const lo = (sketch.entryPrice * BigInt(10_000 - rangeBps)) / 10_000n;
  const hi = (sketch.entryPrice * BigInt(10_000 + rangeBps)) / 10_000n;
  const N = 80;
  const pts: { p: bigint; pnl: number; eq: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const p = lo + ((hi - lo) * BigInt(i)) / BigInt(N);
    const o = outcomeAt(sketch, p > 0n ? p : 1n);
    pts.push({ p, pnl: Number(o.pnl) / 1e6, eq: Number(o.equity) / 1e6 });
  }
  const m = Number(sketch.margin) / 1e6;
  const ys = pts.map((x) => x.pnl).concat([-m, m * 0.2]);
  const ymin = Math.min(...ys);
  const ymax = Math.max(...ys);
  const span = ymax - ymin || 1;
  const x = (p: bigint) => ((Number(p - lo) / Number(hi - lo || 1n)) * (W - PADR - 10)) + 10;
  const y = (v: number) => PADT + (1 - (v - ymin) / span) * (H - PADT - PADB);
  const path = pts.map((q, i) => `${i ? "L" : "M"}${x(q.p).toFixed(1)},${y(q.pnl).toFixed(1)}`).join("");
  const cur = outcomeAt(sketch, price);
  const curX = Math.min(W - PADR, Math.max(10, x(price)));
  const curY = y(Number(cur.pnl) / 1e6);
  const liq = cur.hasLiqPrice && cur.liqPrice >= lo && cur.liqPrice <= hi ? x(cur.liqPrice) : null;
  const near = cur.hasLiqPrice && cur.liqPrice > 0n && Number(price > cur.liqPrice ? price - cur.liqPrice : cur.liqPrice - price) / Number(cur.liqPrice) < 0.01;
  const grid = Array.from({ length: 6 }, (_, i) => ymin + (span * i) / 5);
  const neg = cur.pnl < 0n;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Profit and loss across prices" data-testid={testid} style={{ display: "block" }}>
      {grid.map((g, i) => (
        <g key={i}>
          <line x1={10} x2={W - PADR} y1={y(g)} y2={y(g)} stroke="rgb(255 255 255 / 0.06)" />
          <text x={W - PADR + 10} y={y(g) + 4} fontSize="11" fill="rgb(238 241 240 / 0.55)">
            {g >= 0 ? "+" : "-"}${Math.abs(g).toFixed(Math.abs(span) < 20 ? 2 : 0)}
          </text>
        </g>
      ))}
      {Array.from({ length: 9 }, (_, i) => 10 + ((W - PADR - 10) * i) / 8).map((gx, i) => (
        <line key={i} x1={gx} x2={gx} y1={PADT} y2={H - PADB} stroke="rgb(255 255 255 / 0.04)" />
      ))}
      <line x1={10} x2={W - PADR} y1={y(0)} y2={y(0)} stroke="rgb(255 255 255 / 0.25)" strokeDasharray="3 4" />
      <line x1={10} x2={W - PADR} y1={y(-m)} y2={y(-m)} stroke="rgb(242 54 69 / 0.35)" strokeDasharray="2 5" />
      <text x={14} y={y(-m) - 5} fontSize="10.5" fill="rgb(242 54 69 / 0.8)">
        whole margin lost ({usd(-sketch.margin, 0)})
      </text>
      <line x1={x(sketch.entryPrice)} x2={x(sketch.entryPrice)} y1={PADT} y2={H - PADB} stroke="rgb(255 255 255 / 0.3)" strokeDasharray="3 3" />
      <text x={x(sketch.entryPrice) + 4} y={H - 8} fontSize="10.5" fill="rgb(238 241 240 / 0.6)">
        entry {fmtPrice(sketch.entryPrice)}
      </text>
      {liq !== null ? (
        <g>
          <line x1={liq} x2={liq} y1={PADT} y2={H - PADB} stroke="#f23645" strokeWidth="1.5" className={near ? "blink" : ""} />
          <text x={liq + 4} y={PADT + 12} fontSize="10.5" fill="#f23645">
            liq ≈ {fmtPrice(cur.liqPrice)}
          </text>
        </g>
      ) : null}
      <path d={path} fill="none" stroke="#16c784" strokeWidth="2" className="draw in" style={{ ["--len" as string]: 2400 }} />
      <line x1={curX} x2={curX} y1={PADT} y2={H - PADB} stroke="#1e95e6" strokeWidth="1" />
      <line x1={10} x2={W - PADR} y1={curY} y2={curY} stroke="#1e95e6" strokeWidth="1" strokeDasharray="1 3" />
      <circle cx={curX} cy={curY} r="4.5" fill={neg ? "#f23645" : "#16c784"} stroke="#0b0d11" strokeWidth="2" />
      <rect x={W - PADR + 4} y={curY - 10} width={PADR - 6} height={20} rx="3" fill={neg ? "#f23645" : "#16c784"} />
      <text x={W - PADR + 8} y={curY + 4} fontSize="11.5" fontWeight="600" fill={neg ? "#fff" : "#0b0f00"} className="curve-tag">
        {usd(cur.pnl)}
      </text>
    </svg>
  );
}

/** Semicircle gauge of the margin left (equity / initial margin), 0 % to 150 %. */
export function Gauge({ equityPpm, liquidated, size = 240, testid = "gauge" }: { equityPpm: bigint; liquidated: boolean; size?: number; testid?: string }) {
  const v = Math.max(0, Math.min(1.5, Number(equityPpm) / 1e6));
  const angle = -90 + (v / 1.5) * 180;
  const arc = (a0: number, a1: number) => {
    const r = 80;
    const p = (a: number) => [100 + r * Math.cos(((a - 90) * Math.PI) / 180), 100 + r * Math.sin(((a - 90) * Math.PI) / 180)];
    const [x0, y0] = p(a0);
    const [x1, y1] = p(a1);
    return `M${x0},${y0} A80,80 0 0 1 ${x1},${y1}`;
  };
  return (
    <svg viewBox="0 0 200 118" width={size} className="gauge" role="img" aria-label={`Margin left ${formatFixed(equityPpm, 4, 1)} %`} data-testid={testid}>
      <path d={arc(-90, 90)} stroke="rgb(255 255 255 / 0.08)" strokeWidth="12" fill="none" />
      <path d={arc(-90, -60)} stroke="#f23645" strokeWidth="12" fill="none" opacity="0.85" />
      <path d={arc(-60, 0)} stroke="#1e95e6" strokeWidth="12" fill="none" opacity="0.45" />
      <path d={arc(0, 90)} stroke="#16c784" strokeWidth="12" fill="none" opacity="0.7" />
      {Array.from({ length: 16 }, (_, i) => -90 + i * 12).map((a) => {
        const r1 = 64;
        const r2 = a % 36 === 0 ? 56 : 60;
        const c = Math.cos(((a - 90) * Math.PI) / 180);
        const s = Math.sin(((a - 90) * Math.PI) / 180);
        return <line key={a} x1={100 + r1 * c} y1={100 + r1 * s} x2={100 + r2 * c} y2={100 + r2 * s} stroke="rgb(255 255 255 / 0.35)" strokeWidth="1" />;
      })}
      <text x="18" y="116" fontSize="9" fill="rgb(238 241 240 / 0.5)">0 %</text>
      <text x="92" y="12" fontSize="9" fill="rgb(238 241 240 / 0.5)">75 %</text>
      <text x="164" y="116" fontSize="9" fill="rgb(238 241 240 / 0.5)">150 %</text>
      <g className="needle" style={{ transform: `rotate(${angle}deg)` }}>
        <line x1="100" y1="100" x2="100" y2="34" stroke={liquidated ? "#f23645" : "#eef1f0"} strokeWidth="2.5" strokeLinecap="round" />
      </g>
      <circle cx="100" cy="100" r="6" fill="#16171b" stroke={liquidated ? "#f23645" : "#16c784"} strokeWidth="2" />
    </svg>
  );
}

/** Price levels around the slider price with the equity left at each (bars = share of the initial margin). */
export function MarginLadder({ sketch, price, testid = "ladder" }: { sketch: Sketch; price: bigint; testid?: string }) {
  const step = sketch.entryPrice / 100n || 1n;
  const levels = (dir: 1n | -1n) => Array.from({ length: 6 }, (_, i) => price + dir * step * BigInt(6 - i)).filter((p) => p > 0n);
  const row = (p: bigint, cls: string) => {
    const o = outcomeAt(sketch, p);
    const share = Math.max(0, Math.min(100, Number(o.equityOfMarginPpm) / 1e4));
    return (
      <li key={`${cls}${p}`} className={o.pnl < 0n ? "ask" : "bid"}>
        <i style={{ width: `${share}%` }} />
        <span className={o.pnl < 0n ? "bad" : "good"}>{fmtPrice(p)}</span>
        <span>{usd(o.pnl)}</span>
        <span className={o.liquidated ? "bad" : ""}>{o.liquidated ? "liquidated" : usd(o.equity)}</span>
      </li>
    );
  };
  const cur = outcomeAt(sketch, price);
  return (
    <div data-testid={testid}>
      <div className="ladder" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", padding: "8px 12px", fontSize: 12, color: "var(--muted)" }}>
        <span>Price</span>
        <span style={{ textAlign: "right" }}>PnL</span>
        <span style={{ textAlign: "right" }}>Margin left</span>
      </div>
      <ul className="ladder">{levels(1n).map((p) => row(p, "a"))}</ul>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "10px 12px", gap: 8 }}>
        <span className={`readout md ${cur.pnl < 0n ? "bad" : "good"}`}>{fmtPrice(price)}</span>
        <span className="readout md">{usd(cur.equity)}</span>
      </div>
      <ul className="ladder">{levels(-1n).reverse().map((p) => row(p, "b"))}</ul>
    </div>
  );
}

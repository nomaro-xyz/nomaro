"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { VENUE, DEFAULT_SLIPPAGE_BPS } from "@/config/venue";
import { outcomeAt, leverageOf, problemsOf } from "@/lib/margin/math";
import { EXAMPLE_MOVE_BPS, buildSketch, priceAt, type SketchForm } from "@/lib/margin/form";
import { pct, price as fmtPrice, usd, usdSigned } from "@/lib/margin/units";
import { install, setProbe } from "@/lib/netlog";
import { fromUnits, maxLeverage, scaleOrder, toUnits, type MarketSpec, type OrderInput, type Side } from "@/lib/venue/scale";
import { afterFill, liquidationPrice } from "@/lib/venue/liq";
import { Gauge, MarginLadder, PnlCurve } from "@/components/cockpit/Instruments";
import { ContractCheck, MoveTable, RequestLog, SavedSketches, ShrinkCompare, PreviewNote } from "@/components/cockpit/Panels";
import { SealPanel } from "@/components/seals/SealPanel";
import { GaugeIcon, LockIcon, SealIcon, WaveIcon } from "@/components/site/Icons";
import { useMarkets, useTrading } from "@/components/trade/useTrading";
import { AccountBox, ActivityLog, OrdersTable, PositionsTable, positionsIn, priceText, usdText } from "@/components/trade/TradePanels";

/*
 * The trading cockpit. Markets, marks, funding, the account and every order come from the venue (Lighter on Robinhood
 * Chain); orders are signed in this browser with the trader's own API key and posted straight to the venue. The margin
 * math (lib/margin/math.ts) is the pre-trade preview: drag the price and read PnL, margin left and liquidation before
 * sending. Nomaro's server never sees keys, signatures or orders.
 */

const RANGES = [500, 1000, 2500, 5000];
const BOTTOM = ["Positions", "Open orders", "Activity", "Move table", "Shrink", "Check against contract", "Seal", "Saved", "Requests"] as const;
type Bottom = (typeof BOTTOM)[number];

const hue = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const coinBg = (s: string) => `hsl(${hue(s)} 45% 32%)`;

type Ticket = { side: Side; kind: "market" | "limit"; size: string; limitPrice: string; leverage: number; reduceOnly: boolean; postOnly: boolean; slippageBps: number };
const EXAMPLE_TICKET: Ticket = { side: "buy", kind: "limit", size: "0.5", limitPrice: "2000", leverage: 10, reduceOnly: false, postOnly: false, slippageBps: DEFAULT_SLIPPAGE_BPS };

function Tape({ markets }: { markets: MarketSpec[] }) {
  const items = markets.slice(0, 16);
  const row = (k: string) =>
    items.map((m) => (
      <span key={`${k}${m.marketId}`} className="tape-item">
        <span className="coin" style={{ background: coinBg(m.symbol) }}>
          {m.symbol.slice(0, 1)}
        </span>
        <span>{m.symbol}</span>
        <span className="num">{priceText(m.markPrice)}</span>
        <span className={m.dailyChange < 0 ? "bad" : "good"}>
          {m.dailyChange > 0 ? "+" : ""}
          {m.dailyChange.toFixed(2)} %
        </span>
      </span>
    ));
  return (
    <div className="tape" aria-label={`Live marks on ${VENUE.longName}`} data-testid="tape">
      <div className="tape-track">
        {row("a")}
        {row("b")}
      </div>
    </div>
  );
}

/** Decimal number -> fixed string with `d` places, for the preview sketch only (never signed). */
const fx = (v: number, d: number) => (Number.isFinite(v) && v > 0 ? v.toFixed(d) : "0");

export function Cockpit() {
  const { markets, funding, error: marketsError } = useMarkets();
  const t = useTrading(markets);
  const [marketId, setMarketId] = useState(0);
  const [tk, setTk] = useState<Ticket>({ ...EXAMPLE_TICKET, kind: "market", size: "", limitPrice: "" });
  const [moveBps, setMoveBps] = useState(EXAMPLE_MOVE_BPS);
  const [range, setRange] = useState(1000);
  const [tab, setTab] = useState<Bottom>("Positions");
  const [shrinkPct, setShrinkPct] = useState(50);
  const [search, setSearch] = useState("");
  const [confirming, setConfirming] = useState(false);

  useEffect(() => install(), []);

  const market = markets.find((m) => m.marketId === marketId) ?? markets[0] ?? null;
  const maxLev = market ? Math.floor(maxLeverage(market)) : 1;
  const lev = Math.min(Math.max(1, tk.leverage), maxLev || 1);
  const mark = market ? Number(market.markPrice) : 0;
  const entryNum = tk.kind === "limit" ? Number(tk.limitPrice) : mark;
  const sizeNum = Number(tk.size);

  // Pre-trade preview as a sketch: entry = limit price or mark, notional = size x entry, margin = notional / leverage,
  // maintenance and fee = the venue's numbers for this market.
  const form: SketchForm = {
    isLong: tk.side === "buy",
    entry: fx(entryNum, 8),
    notional: fx(sizeNum * entryNum, 6),
    margin: fx((sizeNum * entryNum) / lev, 6),
    maintPct: market ? fx(market.maintenanceMarginFraction / 100, 4) : "0.5",
    feePct: market ? fx(Number(market.takerFee), 4) : "0",
    fundingPct: "0",
  };
  const built = buildSketch(form);
  const sketch = built.sketch;
  useEffect(() => {
    if (sketch) setProbe([tk.size, tk.limitPrice].filter(Boolean), [sketch.entryPrice, sketch.notional, sketch.margin]);
  }, [sketch, tk.size, tk.limitPrice]);

  const price = sketch ? priceAt(sketch, moveBps) : null;
  const o = sketch && price ? outcomeAt(sketch, price) : null;

  const input: OrderInput = { side: tk.side, kind: tk.kind, size: tk.size, limitPrice: tk.limitPrice, slippageBps: tk.slippageBps, reduceOnly: tk.reduceOnly, postOnly: tk.postOnly };
  const scaled = market && tk.size ? scaleOrder(market, input) : null;

  // Liquidation preview with the venue's rule, using the real account when there is one.
  const venueLiq = useMemo(() => {
    if (!market || !(sizeNum > 0) || !(entryNum > 0)) return null;
    const ins = positionsIn(t, markets);
    const mine = ins.find((p) => p.marketId === market.marketId);
    const delta = tk.side === "buy" ? sizeNum : -sizeNum;
    const next = afterFill(mine?.size ?? 0, mine?.entry ?? 0, delta, entryNum);
    const others = ins.filter((p) => p.marketId !== market.marketId);
    const collateral = t.account ? Number(t.account.collateral) : (sizeNum * entryNum) / lev;
    if (next.size === 0) return { price: null as number | null, withAccount: !!t.account };
    const me = { marketId: market.marketId, size: next.size, entry: next.entry, mark: entryNum, maint: market.maintenanceMarginFraction / 10_000 };
    return { price: liquidationPrice(collateral, [...others, me], market.marketId), withAccount: !!t.account };
  }, [market, markets, sizeNum, entryNum, tk.side, lev, t]);

  const pick = (m: MarketSpec) => {
    setMarketId(m.marketId);
    setConfirming(false);
    setTk((x) => ({ ...x, leverage: Math.min(x.leverage, Math.floor(maxLeverage(m))), limitPrice: x.kind === "limit" ? m.markPrice : x.limitPrice }));
  };
  const set = <K extends keyof Ticket>(k: K, v: Ticket[K]) => {
    setConfirming(false);
    setTk((x) => ({ ...x, [k]: v }));
  };
  const reset = () => {
    const eth = markets.find((m) => m.symbol === "ETH");
    if (eth) setMarketId(eth.marketId);
    setTk({ ...EXAMPLE_TICKET, leverage: Math.min(EXAMPLE_TICKET.leverage, eth ? Math.floor(maxLeverage(eth)) : 10) });
    setMoveBps(EXAMPLE_MOVE_BPS);
    setConfirming(false);
  };
  const sizeInUsd = (usdAmount: number) => {
    if (!market || !(entryNum > 0)) return;
    const base = toUnits(fx(usdAmount / entryNum, market.sizeDecimals + 2), market.sizeDecimals, "down");
    if (base !== null) set("size", fromUnits(base, market.sizeDecimals));
  };

  const shown = markets.filter((m) => m.symbol.toLowerCase().includes(search.toLowerCase()));
  const fundingRate = market ? funding.get(market.marketId) : undefined;
  const canTrade = t.keyState === "ready" && !!scaled?.ok && !t.busy;
  const sideWord = tk.side === "buy" ? (tk.reduceOnly ? "BUY (reduce)" : "LONG") : tk.reduceOnly ? "SELL (reduce)" : "SHORT";

  const submit = async () => {
    if (!market || !scaled?.ok) return;
    if (!confirming) return setConfirming(true);
    setConfirming(false);
    const h = await t.placeOrder(market, input, tk.reduceOnly ? null : lev);
    if (h) setTab("Positions");
  };

  const positionMarkets = (t.account?.positions ?? []).filter((p) => p.openOrderCount > 0).map((p) => p.marketId);
  const orderMarkets = [...new Set([...(market ? [market.marketId] : []), ...positionMarkets])];

  return (
    <div className="term">
      <aside className="rail" aria-label="App">
        <Link href="/cockpit" aria-current="page" title="Trade">
          <GaugeIcon size={18} />
        </Link>
        <Link href="/seals" title="Seals">
          <SealIcon size={18} />
        </Link>
        <Link href="/method" title="Method">
          <WaveIcon size={18} />
        </Link>
        <Link href="/privacy" title="Privacy">
          <LockIcon size={18} />
        </Link>
      </aside>
      <div style={{ minWidth: 0 }}>
        <Tape markets={markets} />
        <div style={{ padding: 8, display: "grid", gap: 8 }}>
          <div className="tpanel" style={{ display: "flex", alignItems: "center", gap: 22, padding: "12px 16px", flexWrap: "wrap" }} data-testid="market-strip">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span className="coin" style={{ width: 32, height: 32, fontSize: 13, background: coinBg(market?.symbol ?? "?") }}>
                {(market?.symbol ?? "?").slice(0, 1)}
              </span>
              <div>
                <div style={{ fontWeight: 600 }} data-testid="strip-symbol">
                  {market ? `${market.symbol}-PERP` : "Loading markets…"}
                </div>
                <div className="tiny">{VENUE.longName}</div>
              </div>
            </div>
            <div className="readout md" data-testid="strip-price">
              {market ? priceText(market.markPrice) : "—"}
            </div>
            <Stat label="Index" value={market ? priceText(market.indexPrice) : "—"} />
            <Stat label="24 h" value={market ? `${market.dailyChange > 0 ? "+" : ""}${market.dailyChange.toFixed(2)} %` : "—"} cls={market && market.dailyChange < 0 ? "bad" : "good"} />
            <Stat label="Funding (1 h)" value={fundingRate !== undefined ? `${(fundingRate * 100).toFixed(4)} %` : "—"} />
            <Stat label="Max leverage" value={market ? `${maxLev}x` : "—"} />
            <Stat label="Maintenance" value={market ? `${(market.maintenanceMarginFraction / 100).toFixed(2)} %` : "—"} />
            <span className={`badge ${marketsError ? "stale" : "live"}`} data-testid="strip-badge">
              {marketsError ? "Venue unreachable" : market ? "Live from the venue" : "Connecting"}
            </span>
            <a className="tiny" href={VENUE.app} target="_blank" rel="noreferrer" style={{ marginLeft: "auto" }}>
              Open on {VENUE.name} ↗
            </a>
          </div>

          <div className="cgrid">
            <div className="tpanel flist" data-testid="market-list">
              <div style={{ padding: 10 }}>
                <input className="input" placeholder="Search markets" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search markets" />
              </div>
              <div className="tiny" style={{ display: "flex", justifyContent: "space-between", padding: "4px 14px 8px" }}>
                <span>Market</span>
                <span>Mark · 24 h</span>
              </div>
              <ul>
                {shown.map((m) => (
                  <li key={m.marketId}>
                    <button type="button" className={`frow ${m.marketId === market?.marketId ? "on" : ""}`} onClick={() => pick(m)} data-testid={`market-${m.symbol}`}>
                      <span className="coin" style={{ background: coinBg(m.symbol) }}>
                        {m.symbol.slice(0, 1)}
                      </span>
                      <span style={{ minWidth: 0, flex: 1, textAlign: "left" }}>
                        <span style={{ display: "block" }}>{m.symbol}</span>
                        <span className="tiny" style={{ display: "block" }}>
                          {Math.floor(maxLeverage(m))}x
                        </span>
                      </span>
                      <span style={{ textAlign: "right" }}>
                        <span className="num" style={{ display: "block" }}>
                          {priceText(m.markPrice)}
                        </span>
                        <span className={`tiny ${m.dailyChange < 0 ? "bad" : "good"}`}>
                          {m.dailyChange > 0 ? "+" : ""}
                          {m.dailyChange.toFixed(2)} %
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
                {markets.length === 0 ? <li className="tiny" style={{ padding: 14 }}>{marketsError ? `Could not read the venue: ${marketsError}` : "Reading the venue's markets…"}</li> : null}
              </ul>
            </div>

            <div style={{ display: "grid", gap: 8, minWidth: 0, alignContent: "start" }}>
              <div className={`tpanel instrument-wrap ${o?.liquidated ? "liq" : ""}`}>
                <div className="ttabs" role="tablist">
                  <button type="button" role="tab" aria-selected="true">
                    Pre-trade preview
                  </button>
                  <Link href="/method" role="tab" aria-selected="false">
                    Method
                  </Link>
                </div>
                <div className="tf">
                  {RANGES.map((r) => (
                    <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)} data-testid={`range-${r}`}>
                      ±{r / 100} %
                    </button>
                  ))}
                  <span className="tiny" style={{ marginLeft: "auto" }}>
                    {sketch ? `${sketch.isLong ? "Long" : "Short"} · ${leverageOf(sketch).toFixed(2)}x · entry ${fmtPrice(sketch.entryPrice)}` : ""}
                  </span>
                </div>
                <div style={{ padding: "6px 8px 0" }}>
                  {sketch && price ? <PnlCurve sketch={sketch} price={price} rangeBps={range} /> : <p className="small" style={{ padding: 30 }}>Enter a size in the order ticket to draw the preview.</p>}
                </div>
                {o && sketch && price ? (
                  <div className="readgrid" data-testid="readouts">
                    <div className="cell">
                      <span className="cell-label">Price move</span>
                      <span className={`readout lg ${moveBps < 0 ? "bad" : moveBps > 0 ? "good" : ""}`} data-testid="ro-move">
                        {moveBps > 0 ? "+" : ""}
                        {(moveBps / 100).toFixed(2)} %
                      </span>
                      <span className="tiny">at {fmtPrice(price)}</span>
                    </div>
                    <div className="cell">
                      <span className="cell-label">Profit / loss</span>
                      <span className={`readout lg ${o.pnl < 0n ? "bad" : "good"}`} data-testid="ro-pnl">
                        {usdSigned(o.pnl)}
                      </span>
                      <span className="tiny">before fees and funding</span>
                    </div>
                    <div className="cell">
                      <span className="cell-label">Of initial margin</span>
                      <span className={`readout lg ${o.pnl < 0n ? "bad" : "good"}`} data-testid="ro-pct">
                        {pct(o.pnlOfMarginPpm, 2, true)}
                      </span>
                      <span className="tiny">of {usd(sketch.margin)}</span>
                    </div>
                    <div className="cell">
                      <span className="cell-label">Margin left</span>
                      <span className={`readout lg ${o.liquidated ? "bad" : ""}`} data-testid="ro-equity">
                        {usd(o.equity)}
                      </span>
                      <span className="tiny">after {usd(o.fees + o.funding)} venue fees</span>
                    </div>
                    <div className="cell">
                      <span className="cell-label">Liquidation ≈ (venue rule)</span>
                      <span className="readout lg bad" data-testid="ro-liq">
                        {venueLiq?.price ? priceText(venueLiq.price) : "none"}
                      </span>
                      <span className="tiny">{venueLiq?.withAccount ? "with your venue account" : "this position alone, margin as collateral"}</span>
                    </div>
                    <div className="cell" style={{ justifyItems: "center" }}>
                      <Gauge equityPpm={o.equityOfMarginPpm} liquidated={o.liquidated} size={170} />
                      <span className={`tiny ${o.liquidated ? "bad" : ""}`}>{o.liquidated ? "Below maintenance at this price" : `${pct(o.equityOfMarginPpm, 1)} of margin left`}</span>
                    </div>
                  </div>
                ) : null}
                <div style={{ padding: "0 16px 12px" }}>
                  <PreviewNote />
                </div>
              </div>

              <div className="tpanel">
                <div className="ttabs" role="tablist" aria-label="Details" style={{ overflowX: "auto" }}>
                  {BOTTOM.map((b) => (
                    <button key={b} type="button" role="tab" aria-selected={tab === b} onClick={() => setTab(b)} data-testid={`tab-${b.split(" ")[0].toLowerCase()}`}>
                      {b}
                    </button>
                  ))}
                </div>
                <div className="tabpanel" key={tab} style={{ padding: 14 }}>
                  {tab === "Positions" ? (
                    <PositionsTable t={t} markets={markets} onPick={(id) => setMarketId(id)} />
                  ) : tab === "Open orders" ? (
                    <OrdersTable t={t} markets={markets} marketIds={orderMarkets} />
                  ) : tab === "Activity" ? (
                    <ActivityLog t={t} />
                  ) : tab === "Requests" ? (
                    <RequestLog />
                  ) : !sketch ? (
                    <p className="small">Enter a size in the order ticket first.</p>
                  ) : tab === "Move table" ? (
                    <MoveTable sketch={sketch} moveBps={moveBps} onPick={setMoveBps} />
                  ) : tab === "Shrink" ? (
                    <ShrinkCompare sketch={sketch} price={price!} shrinkPct={shrinkPct} setShrinkPct={setShrinkPct} />
                  ) : tab === "Check against contract" ? (
                    <ContractCheck sketch={sketch} moveBps={moveBps} />
                  ) : tab === "Seal" ? (
                    <SealPanel sketch={sketch} />
                  ) : (
                    <SavedSketches
                      sketch={sketch}
                      moveBps={moveBps}
                      onLoad={(f, b) => {
                        const e = Number(f.entry);
                        setTk((x) => ({ ...x, side: f.isLong ? "buy" : "sell", kind: "limit", limitPrice: f.entry, size: e > 0 ? String(Number(f.notional) / e) : x.size, leverage: Math.max(1, Math.round(Number(f.notional) / Number(f.margin))) }));
                        setMoveBps(b);
                      }}
                    />
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: "grid", gap: 8, alignContent: "start", minWidth: 0 }}>
              <div className="tpanel" data-testid="ticket">
                <div className="panel-head" style={{ borderBottom: 0 }}>
                  <span className="panel-title">Order · {market?.symbol ?? "…"}</span>
                  <button type="button" className="tiny" onClick={reset} style={{ cursor: "pointer" }} data-testid="reset-example">
                    Load the example
                  </button>
                </div>
                <div style={{ padding: "0 14px 14px", display: "grid", gap: 12 }}>
                  <div className={`sideseg ${tk.side === "buy" ? "" : "short"}`}>
                    <span className="fill" aria-hidden="true" />
                    <button type="button" aria-pressed={tk.side === "buy"} onClick={() => set("side", "buy")} data-testid="side-long">
                      LONG
                    </button>
                    <button type="button" aria-pressed={tk.side === "sell"} onClick={() => set("side", "sell")} data-testid="side-short">
                      SHORT
                    </button>
                  </div>
                  <div className="ttabs" style={{ padding: 0 }} role="tablist">
                    <button type="button" role="tab" aria-selected={tk.kind === "market"} onClick={() => set("kind", "market")} data-testid="kind-market">
                      Market
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tk.kind === "limit"}
                      onClick={() => {
                        setConfirming(false);
                        setTk((x) => ({ ...x, kind: "limit", limitPrice: x.limitPrice || (market?.markPrice ?? "") }));
                      }}
                      data-testid="kind-limit"
                    >
                      Limit
                    </button>
                  </div>
                  {tk.kind === "limit" ? (
                    <Field label="Limit price" unit="USD" value={tk.limitPrice} onChange={(v) => set("limitPrice", v)} testid="in-entry" hint={market ? `tick ${fromUnits(1n, market.priceDecimals)}` : ""} />
                  ) : (
                    <div className="field">
                      <label htmlFor="in-slip">
                        <span>Worst price (slippage from mark)</span>
                        <span className="faint">{scaled?.ok && market ? priceText(fromUnits(scaled.order.price, market.priceDecimals)) : ""}</span>
                      </label>
                      <select id="in-slip" className="input" value={tk.slippageBps} onChange={(e) => set("slippageBps", Number(e.target.value))} data-testid="in-slip">
                        {[10, 25, 50, 100, 200].map((b) => (
                          <option key={b} value={b}>
                            {b / 100} %
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <Field label="Size" unit={market?.symbol ?? ""} value={tk.size} onChange={(v) => set("size", v)} testid="in-size" hint={sizeNum > 0 && entryNum > 0 ? `≈ ${usdText(sizeNum * entryNum)}` : market ? `min ${market.minBaseAmount}` : ""} />
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {[100, 500, 1000, 5000].map((u) => (
                      <button key={u} type="button" className="chip" onClick={() => sizeInUsd(u)} data-testid={`usd-${u}`}>
                        ${u.toLocaleString("en-US")}
                      </button>
                    ))}
                  </div>
                  {!tk.reduceOnly ? (
                    <div className="field">
                      <span className="lbl">
                        <span>Leverage</span>
                        <span data-testid="lev-value">
                          {lev}x <span className="faint">max {maxLev}x</span>
                        </span>
                      </span>
                      <input type="range" className="pslider" min={1} max={Math.max(1, maxLev)} step={1} value={lev} onChange={(e) => set("leverage", Number(e.target.value))} aria-label="Leverage" data-testid="lev-slider" style={{ ["--p" as string]: `${((lev - 1) / Math.max(1, maxLev - 1)) * 100}%` }} />
                    </div>
                  ) : null}
                  <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }} className="tiny">
                    <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input type="checkbox" checked={tk.reduceOnly} onChange={(e) => set("reduceOnly", e.target.checked)} data-testid="in-reduce" /> Reduce-only
                    </label>
                    {tk.kind === "limit" ? (
                      <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input type="checkbox" checked={tk.postOnly} onChange={(e) => set("postOnly", e.target.checked)} data-testid="in-post" /> Post-only
                      </label>
                    ) : null}
                  </div>
                  {scaled && !scaled.ok ? <p className="alert" data-testid="ticket-error">{scaled.error}</p> : null}
                  {built.bits && tk.size ? <p className="alert">{problemsOf(built.bits).join(" ")}</p> : null}
                  {sketch && market ? (
                    <div className="rows" data-testid="ticket-preview">
                      <div className="kv">
                        <span>Order value</span>
                        <span>{usd(sketch.notional)}</span>
                      </div>
                      <div className="kv">
                        <span>Margin at {lev}x</span>
                        <span>{usd(sketch.margin)}</span>
                      </div>
                      <div className="kv">
                        <span>Venue taker fee</span>
                        <span>{Number(market.takerFee).toFixed(4)} %</span>
                      </div>
                      <div className="kv">
                        <span>Liquidation ≈</span>
                        <span className="bad">{venueLiq?.price ? priceText(venueLiq.price) : "none"}</span>
                      </div>
                      <div className="kv">
                        <span>PnL at {(moveBps / 100).toFixed(2)} %</span>
                        <span className={o && o.pnl < 0n ? "bad" : "good"}>{o ? `${usdSigned(o.pnl)} (${pct(o.pnlOfMarginPpm, 1, true)})` : "—"}</span>
                      </div>
                    </div>
                  ) : null}
                  <div className="field">
                    <span className="lbl">
                      <span>What-if price move</span>
                      <span className={moveBps < 0 ? "bad" : moveBps > 0 ? "good" : ""}>
                        {moveBps > 0 ? "+" : ""}
                        {(moveBps / 100).toFixed(2)} %
                      </span>
                    </span>
                    <input
                      type="range"
                      className="pslider"
                      min={-range}
                      max={range}
                      step={range >= 2500 ? 25 : 5}
                      value={Math.max(-range, Math.min(range, moveBps))}
                      onChange={(e) => setMoveBps(Number(e.target.value))}
                      aria-label="What-if price move"
                      data-testid="move-slider"
                      style={{ ["--p" as string]: `${((moveBps + range) / (2 * range)) * 100}%` }}
                    />
                  </div>
                  {confirming && scaled?.ok && market ? (
                    <p className="alert" data-testid="confirm-text">
                      Sign and send to {VENUE.name}: {tk.side === "buy" ? "buy" : "sell"} {fromUnits(scaled.order.baseAmount, market.sizeDecimals)} {market.symbol}{" "}
                      {tk.kind === "market" ? `at market, worst ${fromUnits(scaled.order.price, market.priceDecimals)}` : `limit ${fromUnits(scaled.order.price, market.priceDecimals)}`}
                      {tk.reduceOnly ? ", reduce-only" : `, ${lev}x`}. Press again to confirm.
                    </p>
                  ) : null}
                  <button type="button" className={`bigbtn ${tk.side === "sell" ? "short" : ""}`} onClick={() => void submit()} disabled={!canTrade} data-testid="place-order">
                    {t.busy && t.busy !== "Enable trading" ? `${t.busy}…` : confirming ? `CONFIRM ${sideWord}` : t.keyState === "ready" ? `${sideWord} ${market?.symbol ?? ""}` : "ENABLE TRADING TO PLACE ORDERS"}
                  </button>
                  {t.log[0] ? (
                    <p className={`tiny ${t.log[0].kind === "error" ? "bad" : t.log[0].kind === "ok" ? "good" : ""}`} data-testid="last-result">
                      {t.log[0].text}
                    </p>
                  ) : null}
                  <p className="tiny">Orders are signed in your browser and sent straight to {VENUE.name}. Execution, margin and liquidation are the venue&apos;s. Trading perps can lose your whole margin.</p>
                </div>
              </div>
              <AccountBox t={t} />
              <div className="tpanel">
                <div className="ttabs">
                  <button type="button" role="tab" aria-selected="true">
                    Margin ladder
                  </button>
                </div>
                {sketch && price ? <MarginLadder sketch={sketch} price={price} /> : null}
                <p className="tiny" style={{ padding: "6px 12px 12px" }}>
                  Price levels 1 % of entry apart around the what-if price; bars show the margin left.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, cls }: { label: string; value: string; cls?: string }) {
  return (
    <div className="tiny" style={{ display: "grid" }}>
      <span>{label}</span>
      <span className={`num ${cls ?? "muted"}`}>{value}</span>
    </div>
  );
}

function Field({ label, unit, value, onChange, testid, hint }: { label: string; unit: string; value: string; onChange: (v: string) => void; testid: string; hint?: string }) {
  return (
    <div className="field">
      <label htmlFor={testid}>
        <span>{label}</span>
        {hint ? <span className="faint">{hint}</span> : null}
      </label>
      <div className="inwrap">
        <input id={testid} className="input" inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value.replace(",", "."))} data-testid={testid} />
        <span className="unit">{unit}</span>
      </div>
    </div>
  );
}

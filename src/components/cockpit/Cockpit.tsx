"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CHAIN, explorerAddress } from "@/config/brand";
import { useFeeds, type FeedRead } from "@/components/site/useChain";
import { outcomeAt, leverageOf, problemsOf } from "@/lib/margin/math";
import { EXAMPLE_FORM, EXAMPLE_MOVE_BPS, buildSketch, priceAt, type SketchForm } from "@/lib/margin/form";
import { ago, fixedToString, pct, price as fmtPrice, usd, usdSigned } from "@/lib/margin/units";
import { install, setProbe } from "@/lib/netlog";
import { Gauge, MarginLadder, PnlCurve } from "@/components/cockpit/Instruments";
import { ContractCheck, MoveTable, RequestLog, SavedSketches, ShrinkCompare, SimNote } from "@/components/cockpit/Panels";
import { SealPanel } from "@/components/seals/SealPanel";
import { GaugeIcon, LockIcon, SealIcon, WaveIcon } from "@/components/site/Icons";

/*
 * The margin cockpit. Everything below runs in the browser: the form, the math (lib/margin/math.ts), the instruments. The only
 * network requests are the live feed list (no parameters), chain status, and what the visitor explicitly asks for (contract
 * check, seal dry run, wallet). The "Requests" tab lists every one of them.
 */

const RANGES = [500, 1000, 2500, 5000];
const BOTTOM = ["Move table", "Shrink the position", "Check against contract", "Seal", "Saved", "Requests"] as const;
type Bottom = (typeof BOTTOM)[number];

const COIN_BG: Record<string, string> = { ETH: "#627eea", NVDA: "#76b900", TSLA: "#cc0000", AAPL: "#555b66", SPY: "#1e5aa8", QQQ: "#6b3fa0" };

const feedPrice = (f: FeedRead) => (f.answer ? fixedToString(BigInt(f.answer), f.decimals) : null);

function Tape({ feeds }: { feeds: FeedRead[] }) {
  const items = feeds.length ? feeds : [];
  const row = (k: string) =>
    items.map((f) => (
      <span key={`${k}${f.id}`} className="tape-item">
        <span className="coin" style={{ background: COIN_BG[f.id] ?? "#2a2b2f" }}>
          {f.id.slice(0, 1)}
        </span>
        <span>{f.description}</span>
        <span className="num">{f.answer ? fmtPrice(BigInt(f.answer)) : "—"}</span>
        <span className={f.stale ? "faint" : "good"}>{f.updatedAt ? `${ago(f.ageSec ?? 0)} ago` : "no round"}</span>
      </span>
    ));
  return (
    <div className="tape" aria-label="Live Chainlink rounds on Robinhood Chain" data-testid="tape">
      <div className="tape-track">
        {row("a")}
        {row("b")}
      </div>
    </div>
  );
}

export function Cockpit() {
  const { data: feedsSnap, error: feedsError } = useFeeds(30_000);
  const feeds = feedsSnap?.feeds ?? [];
  const [typed, setForm] = useState<SketchForm>(EXAMPLE_FORM);
  const [touched, setTouched] = useState(false);
  const [moveBps, setMoveBps] = useState(EXAMPLE_MOVE_BPS);
  const [range, setRange] = useState(1000);
  const [feedId, setFeedId] = useState("ETH");
  const [tab, setTab] = useState<Bottom>("Move table");
  const [formTab, setFormTab] = useState<"basic" | "costs">("basic");
  const [shrinkPct, setShrinkPct] = useState(50);
  const [search, setSearch] = useState("");

  useEffect(() => install(), []);

  const feed = feeds.find((f) => f.id === feedId) ?? null;
  const live = feed && feed.answer && !feed.stale;
  // Until the trader types, the entry follows the selected feed's latest round.
  const followed = !touched && feed ? feedPrice(feed) : null;
  const form = followed ? { ...typed, entry: followed } : typed;

  const built = buildSketch(form);
  const sketch = built.sketch;
  useEffect(() => {
    if (sketch) setProbe([form.entry, form.notional, form.margin], [sketch.entryPrice, sketch.notional, sketch.margin]);
  }, [sketch, form.entry, form.notional, form.margin]);

  const set = (k: keyof SketchForm, v: string | boolean) => {
    setTouched(true);
    setForm({ ...form, [k]: v });
  };
  const pickFeed = (f: FeedRead) => {
    setFeedId(f.id);
    const p = feedPrice(f);
    if (p) {
      setTouched(true);
      setForm((x) => ({ ...x, entry: p }));
    }
  };
  const reset = () => {
    setForm({ ...EXAMPLE_FORM, entry: feed ? (feedPrice(feed) ?? EXAMPLE_FORM.entry) : EXAMPLE_FORM.entry });
    setMoveBps(EXAMPLE_MOVE_BPS);
  };

  const price = sketch ? priceAt(sketch, moveBps) : null;
  const o = sketch && price ? outcomeAt(sketch, price) : null;
  const entrySource = !touched && feed?.answer ? (live ? "live" : "stale") : touched ? "typed" : "sample";
  const shown = feeds.filter((f) => `${f.id} ${f.description} ${f.label}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="term">
      <aside className="rail" aria-label="App">
        <Link href="/cockpit" aria-current="page" title="Simulator">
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
        <Tape feeds={feeds} />
        <div style={{ padding: 8, display: "grid", gap: 8 }}>
          {/* market strip */}
          <div className="tpanel" style={{ display: "flex", alignItems: "center", gap: 22, padding: "12px 16px", flexWrap: "wrap" }} data-testid="market-strip">
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span className="coin" style={{ width: 32, height: 32, fontSize: 13, background: COIN_BG[feedId] ?? "#2a2b2f" }}>
                {feedId.slice(0, 1)}
              </span>
              <div>
                <div style={{ fontWeight: 600 }}>{feed?.description ?? "ETH / USD"}</div>
                <div className="tiny">Chainlink · {CHAIN.name}</div>
              </div>
            </div>
            <div className={`readout md ${live ? "good" : ""}`} data-testid="strip-price">
              {feed?.answer ? fmtPrice(BigInt(feed.answer)) : "—"}
            </div>
            <div className="tiny" style={{ display: "grid" }}>
              <span>Round</span>
              <span className="mono muted">{feed?.roundId ? `…${feed.roundId.slice(-6)}` : "—"}</span>
            </div>
            <div className="tiny" style={{ display: "grid" }}>
              <span>Updated</span>
              <span className="muted">{feed?.updatedAt ? `${ago(feed.ageSec ?? 0)} ago` : "—"}</span>
            </div>
            <div className="tiny" style={{ display: "grid" }}>
              <span>Head block</span>
              <span className="muted num">{feedsSnap?.block?.toLocaleString("en-US") ?? "—"}</span>
            </div>
            <span className={`badge ${live ? "live" : "stale"}`} data-testid="strip-badge">
              {feedsError && !feed ? "Feeds unreachable · sample price" : live ? "Live round" : feed?.answer ? "Stale round · sample price" : "Sample price"}
            </span>
            {feed ? (
              <a className="tiny" href={explorerAddress(feed.feed)} target="_blank" rel="noreferrer" style={{ marginLeft: "auto" }}>
                Feed contract ↗
              </a>
            ) : null}
          </div>

          <div className="cgrid">
            {/* feed list */}
            <div className="tpanel flist" data-testid="feed-list">
              <div style={{ padding: 10 }}>
                <input className="input" placeholder="Search feeds" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search feeds" />
              </div>
              <div className="tiny" style={{ display: "flex", justifyContent: "space-between", padding: "4px 14px 8px" }}>
                <span>Feed</span>
                <span>Price · age</span>
              </div>
              <ul>
                {shown.map((f) => (
                  <li key={f.id}>
                    <button type="button" className={`frow ${f.id === feedId ? "on" : ""}`} onClick={() => pickFeed(f)} data-testid={`feed-${f.id}`}>
                      <span className="coin" style={{ background: COIN_BG[f.id] ?? "#2a2b2f" }}>
                        {f.id.slice(0, 1)}
                      </span>
                      <span style={{ minWidth: 0, flex: 1, textAlign: "left" }}>
                        <span style={{ display: "block" }}>{f.id}</span>
                        <span className="tiny" style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {f.label}
                        </span>
                      </span>
                      <span style={{ textAlign: "right" }}>
                        <span className="num" style={{ display: "block" }}>
                          {f.answer ? fmtPrice(BigInt(f.answer)) : "—"}
                        </span>
                        <span className={`tiny ${f.stale ? "" : "good"}`}>{f.updatedAt ? (f.stale ? `stale · ${ago(f.ageSec ?? 0)}` : `${ago(f.ageSec ?? 0)} ago`) : "no round"}</span>
                      </span>
                    </button>
                  </li>
                ))}
                {feeds.length === 0 ? <li className="tiny" style={{ padding: 14 }}>{feedsError ? "Feeds could not be read. The simulator works with typed prices." : "Reading Chainlink rounds…"}</li> : null}
              </ul>
              <p className="tiny" style={{ padding: 14 }}>
                Click a feed to use its latest round as the entry. Stock feeds pause outside market hours; an old round is labelled stale.
              </p>
            </div>

            {/* centre: curve + readouts */}
            <div style={{ display: "grid", gap: 8, minWidth: 0, alignContent: "start" }}>
              <div className={`tpanel instrument-wrap ${o?.liquidated ? "liq" : ""}`}>
                <div className="ttabs" role="tablist">
                  <button type="button" role="tab" aria-selected="true">
                    PnL curve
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
                <div style={{ padding: "6px 8px 0" }}>{sketch && price ? <PnlCurve sketch={sketch} price={price} rangeBps={range} /> : <p className="small" style={{ padding: 30 }}>Fix the sketch on the right to draw the curve.</p>}</div>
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
                      <span className="tiny">after {usd(o.fees + o.funding)} fees + funding</span>
                    </div>
                    <div className="cell">
                      <span className="cell-label">Liquidation ≈</span>
                      <span className="readout lg bad" data-testid="ro-liq">
                        {o.hasLiqPrice ? fmtPrice(o.liqPrice) : "none"}
                      </span>
                      <span className="tiny">{o.hasLiqPrice ? `${(((Number(o.liqPrice) - Number(sketch.entryPrice)) / Number(sketch.entryPrice)) * 100).toFixed(2)} % from entry` : "no liquidation price above $0"}</span>
                    </div>
                    <div className="cell" style={{ justifyItems: "center" }}>
                      <Gauge equityPpm={o.equityOfMarginPpm} liquidated={o.liquidated} size={170} />
                      <span className={`tiny ${o.liquidated ? "bad" : ""}`}>{o.liquidated ? "Liquidated at this price (approx.)" : `${pct(o.equityOfMarginPpm, 1)} of margin left`}</span>
                    </div>
                  </div>
                ) : null}
                <div style={{ padding: "0 16px 12px" }}>
                  <SimNote />
                </div>
              </div>

              <div className="tpanel">
                <div className="ttabs" role="tablist" aria-label="Details">
                  {BOTTOM.map((b) => (
                    <button key={b} type="button" role="tab" aria-selected={tab === b} onClick={() => setTab(b)} data-testid={`tab-${b.split(" ")[0].toLowerCase()}`}>
                      {b}
                    </button>
                  ))}
                </div>
                <div className="tabpanel" key={tab} style={{ padding: 14 }}>
                  {!sketch ? (
                    <p className="small">Fix the sketch first.</p>
                  ) : tab === "Move table" ? (
                    <MoveTable sketch={sketch} moveBps={moveBps} onPick={setMoveBps} />
                  ) : tab === "Shrink the position" ? (
                    <ShrinkCompare sketch={sketch} price={price!} shrinkPct={shrinkPct} setShrinkPct={setShrinkPct} />
                  ) : tab === "Check against contract" ? (
                    <ContractCheck sketch={sketch} moveBps={moveBps} />
                  ) : tab === "Seal" ? (
                    <SealPanel sketch={sketch} />
                  ) : tab === "Saved" ? (
                    <SavedSketches
                      sketch={sketch}
                      moveBps={moveBps}
                      onLoad={(f, b) => {
                        setTouched(true);
                        setForm(f);
                        setMoveBps(b);
                      }}
                    />
                  ) : (
                    <RequestLog />
                  )}
                </div>
              </div>
            </div>

            {/* right: sketch form + ladder */}
            <div style={{ display: "grid", gap: 8, alignContent: "start", minWidth: 0 }}>
              <div className="tpanel" data-testid="sketch-form">
                <div className="panel-head" style={{ borderBottom: 0 }}>
                  <span className="panel-title">Position sketch</span>
                  <button type="button" className="tiny" onClick={reset} style={{ cursor: "pointer" }} data-testid="reset-example">
                    Reset to the example
                  </button>
                </div>
                <div style={{ padding: "0 14px 14px", display: "grid", gap: 12 }}>
                  <div className={`sideseg ${form.isLong ? "" : "short"}`}>
                    <span className="fill" aria-hidden="true" />
                    <button type="button" aria-pressed={form.isLong} onClick={() => set("isLong", true)} data-testid="side-long">
                      LONG
                    </button>
                    <button type="button" aria-pressed={!form.isLong} onClick={() => set("isLong", false)} data-testid="side-short">
                      SHORT
                    </button>
                  </div>
                  <div className="ttabs" style={{ padding: 0 }} role="tablist">
                    <button type="button" role="tab" aria-selected={formTab === "basic"} onClick={() => setFormTab("basic")}>
                      Position
                    </button>
                    <button type="button" role="tab" aria-selected={formTab === "costs"} onClick={() => setFormTab("costs")} data-testid="tab-costs">
                      Costs and rules
                    </button>
                  </div>
                  {formTab === "basic" ? (
                    <div style={{ display: "grid", gap: 10 }}>
                      <Field label="Entry price" unit="USD" value={form.entry} err={built.errors.entry} onChange={(v) => set("entry", v)} testid="in-entry" hint={entrySource === "live" ? "live round" : entrySource === "stale" ? "stale round" : entrySource === "typed" ? "typed" : "sample price"} />
                      <Field label="Position size (notional)" unit="USD" value={form.notional} err={built.errors.notional} onChange={(v) => set("notional", v)} testid="in-notional" />
                      <Field label="Margin" unit="USD" value={form.margin} err={built.errors.margin} onChange={(v) => set("margin", v)} testid="in-margin" hint={sketch ? `${leverageOf(sketch).toFixed(2)}x` : ""} />
                    </div>
                  ) : (
                    <div style={{ display: "grid", gap: 10 }}>
                      <Field label="Fee per side" unit="%" value={form.feePct} err={built.errors.feePct} onChange={(v) => set("feePct", v)} testid="in-fee" hint="default 0" />
                      <Field label="Funding paid over the hold (− = received)" unit="%" value={form.fundingPct} err={built.errors.fundingPct} onChange={(v) => set("fundingPct", v)} testid="in-funding" hint="default 0" />
                      <Field label="Maintenance margin rate" unit="%" value={form.maintPct} err={built.errors.maintPct} onChange={(v) => set("maintPct", v)} testid="in-maint" hint="assumption" />
                      <p className="tiny">Fees and funding are your inputs, not a venue&apos;s schedule. The maintenance rate only moves the liquidation estimate; venues set their own.</p>
                    </div>
                  )}
                  {built.bits ? <p className="alert">{problemsOf(built.bits).join(" ")}</p> : null}
                  <div className="field">
                    <span className="lbl">
                      <span>Simulated price move</span>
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
                      aria-label="Simulated price move"
                      data-testid="move-slider"
                      style={{ ["--p" as string]: `${((moveBps + range) / (2 * range)) * 100}%` }}
                    />
                    <div className="tiny" style={{ display: "flex", justifyContent: "space-between" }}>
                      <span>−{range / 100} %</span>
                      <span>−{range / 200} %</span>
                      <span>0</span>
                      <span>+{range / 200} %</span>
                      <span>+{range / 100} %</span>
                    </div>
                  </div>
                  {o && sketch ? (
                    <div className="rows">
                      <div className="kv">
                        <span>PnL at this move</span>
                        <span className={o.pnl < 0n ? "bad" : "good"}>
                          {usdSigned(o.pnl)} ({pct(o.pnlOfMarginPpm, 1, true)})
                        </span>
                      </div>
                      <div className="kv">
                        <span>Margin left</span>
                        <span>{usd(o.equity)}</span>
                      </div>
                    </div>
                  ) : null}
                  <button type="button" className="bigbtn" onClick={() => setTab("Seal")} disabled={!sketch} data-testid="go-seal">
                    SEAL THIS SKETCH
                  </button>
                  <p className="tiny">Everything on this page is computed in your browser. Nothing you type is sent to this site.</p>
                </div>
              </div>
              <div className="tpanel">
                <div className="ttabs">
                  <button type="button" role="tab" aria-selected="true">
                    Margin ladder
                  </button>
                </div>
                {sketch && price ? <MarginLadder sketch={sketch} price={price} /> : null}
                <p className="tiny" style={{ padding: "6px 12px 12px" }}>
                  Price levels 1 % of entry apart around the simulated price; bars show the margin left.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, unit, value, err, onChange, testid, hint }: { label: string; unit: string; value: string; err?: string; onChange: (v: string) => void; testid: string; hint?: string }) {
  return (
    <div className="field">
      <label htmlFor={testid}>
        <span>{label}</span>
        {hint ? <span className="faint">{hint}</span> : null}
      </label>
      <div className="inwrap">
        <input id={testid} className={`input ${err ? "err" : ""}`} inputMode="decimal" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid} />
        <span className="unit">{unit}</span>
      </div>
      {err ? <span className="alert">{err}</span> : null}
    </div>
  );
}

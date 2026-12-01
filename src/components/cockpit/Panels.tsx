"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { outcomeAt, type Outcome, type Sketch } from "@/lib/margin/math";
import { MOVE_ROWS, formOf, priceAt, withNotional, type SketchForm } from "@/lib/margin/form";
import { pct, price as fmtPrice, usd, usdSigned } from "@/lib/margin/units";
import { compareWithContract, type Comparison } from "@/lib/seal/onchain";
import { netEntries, subscribe } from "@/lib/netlog";
import { storageKey } from "@/config/storage";
import { sealLive } from "@/config/contracts";
import { TrashIcon } from "@/components/site/Icons";

/* Bottom-table panels of the cockpit: move table, shrink compare, contract check, saved sketches, request log. */

export function PreviewNote() {
  return (
    <p className="tiny" data-testid="preview-note">
      Preview: results at a what-if price, not a forecast. The venue applies its own mark price, funding, slippage and liquidation engine; its numbers in the
      Positions tab are the ones that count.
    </p>
  );
}

export function MoveTable({ sketch, moveBps, onPick }: { sketch: Sketch; moveBps: number; onPick: (bps: number) => void }) {
  return (
    <div className="scrollx">
      <table className="tbl" data-testid="move-table">
        <thead>
          <tr>
            <th>Move</th>
            <th className="r">Price</th>
            <th className="r">PnL</th>
            <th className="r">Of margin</th>
            <th className="r">Fees + funding</th>
            <th className="r">Margin left</th>
            <th>State</th>
          </tr>
        </thead>
        <tbody>
          {MOVE_ROWS.map((bps) => {
            const p = priceAt(sketch, bps);
            const o = outcomeAt(sketch, p);
            return (
              <tr key={bps} className={bps === moveBps ? "on" : ""} onClick={() => onPick(bps)} style={{ cursor: "pointer" }} data-testid={`move-${bps}`}>
                <td className={bps < 0 ? "bad" : "good"}>
                  {bps > 0 ? "+" : ""}
                  {(bps / 100).toFixed(0)} %
                </td>
                <td className="r">{fmtPrice(p)}</td>
                <td className={`r ${o.pnl < 0n ? "bad" : "good"}`}>{usdSigned(o.pnl)}</td>
                <td className={`r ${o.pnl < 0n ? "bad" : "good"}`}>{pct(o.pnlOfMarginPpm, 2, true)}</td>
                <td className="r">{usd(o.fees + o.funding)}</td>
                <td className="r">{usd(o.equity)}</td>
                <td>{o.liquidated ? <span className="chip bad">liquidated</span> : <span className="chip">open</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ShrinkCompare({ sketch, price, shrinkPct, setShrinkPct }: { sketch: Sketch; price: bigint; shrinkPct: number; setShrinkPct: (n: number) => void }) {
  const small = withNotional(sketch, (sketch.notional * BigInt(shrinkPct)) / 100n || 1n);
  const a = outcomeAt(sketch, price);
  const b = outcomeAt(small, price);
  const col = (title: string, s: Sketch, o: Outcome, testid: string) => (
    <div className="card" style={{ padding: 16, display: "grid", gap: 10 }} data-testid={testid}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span className="h4">{title}</span>
        <span className="chip">{usd(s.notional, 0)} size</span>
      </div>
      <div className={`readout lg ${o.pnl < 0n ? "bad" : "good"}`}>{usdSigned(o.pnl)}</div>
      <div className="small">{pct(o.pnlOfMarginPpm, 1, true)} of the same {usd(s.margin, 0)} margin</div>
      <div className="bar">
        <i className={o.liquidated ? "bad" : o.equityOfMarginPpm < 500_000n ? "" : "good"} style={{ width: `${Math.max(0, Math.min(100, Number(o.equityOfMarginPpm) / 1e4))}%` }} />
      </div>
      <div className="kv">
        <span>Margin left</span>
        <span>{usd(o.equity)}</span>
      </div>
      <div className="kv">
        <span>Liquidation price ≈</span>
        <span>{o.hasLiqPrice ? fmtPrice(o.liqPrice) : "none above $0"}</span>
      </div>
    </div>
  );
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span className="small">Smaller position:</span>
        {[25, 50, 75].map((n) => (
          <button key={n} type="button" className={`chip ${shrinkPct === n ? "amber" : ""}`} onClick={() => setShrinkPct(n)} data-testid={`shrink-${n}`}>
            {n} % of the size
          </button>
        ))}
      </div>
      <div className="grid2" style={{ gap: 12 }}>
        {col("As sketched", sketch, a, "shrink-a")}
        {col(`Shrunk to ${shrinkPct} %`, small, b, "shrink-b")}
      </div>
      <PreviewNote />
    </div>
  );
}

export function ContractCheck({ sketch, moveBps }: { sketch: Sketch; moveBps: number }) {
  const [raw, setState] = useState<{ busy: boolean; result: Comparison | null; error: string | null; sig: string }>({ busy: false, result: null, error: null, sig: "" });
  // A result belongs to the sketch it was computed for: any change hides it.
  const sig = `${JSON.stringify(sketch, (_, v) => (typeof v === "bigint" ? v.toString() : v))}|${moveBps}`;
  const state = raw.sig === sig ? raw : { busy: false, result: null, error: null, sig };
  const prices = [priceAt(sketch, moveBps), ...MOVE_ROWS.map((b) => priceAt(sketch, b))];
  const run = async () => {
    setState({ busy: true, result: null, error: null, sig });
    try {
      const browser = prices.map((p) => outcomeAt(sketch, p));
      setState({ busy: false, result: await compareWithContract(sketch, prices, browser), error: null, sig });
    } catch (e) {
      setState({ busy: false, result: null, error: e instanceof Error ? e.message : String(e), sig });
    }
  };
  const r = state.result;
  const all = r ? r.rows.every((x) => x.same) : false;
  return (
    <div style={{ display: "grid", gap: 12 }} data-testid="contract-check">
      <p className="small">
        The browser computes every number with the same integer arithmetic as NomaroMarginMath on chain. This check sends your sketch and {prices.length} prices to the contract&apos;s
        <span className="mono"> previewMany()</span> in one eth_call and compares all eleven fields per price.
      </p>
      <div className="note">
        Privacy: this is the one action on the page that sends your numbers anywhere. The call goes from your browser straight to a public {""}
        Robinhood Chain RPC, never to this site&apos;s server, and only when you press the button.{" "}
        {sealLive() ? "It reads the deployed contract." : "The contract is not deployed yet, so the call runs this build's compiled contract code at a throwaway address (eth_call state override); nothing is written."}
      </div>
      <div>
        <button type="button" className="btn primary" onClick={run} disabled={state.busy} data-testid="contract-check-run">
          {state.busy ? "Asking the contract…" : "Check this math against the contract"}
        </button>
      </div>
      {state.error ? <p className="alert">{state.error}</p> : null}
      {r ? (
        <div style={{ display: "grid", gap: 8 }}>
          <p className={all ? "good" : "bad"} data-testid="contract-check-verdict">
            {all ? `Match: all ${r.rows.length} prices, every field identical.` : "Mismatch: see the rows below."} <span className="tiny">via {new URL(r.endpoint).host}</span>
          </p>
          <div className="scrollx">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Price</th>
                  <th className="r">PnL (browser)</th>
                  <th className="r">PnL (contract)</th>
                  <th className="r">Equity (contract)</th>
                  <th>Fields</th>
                </tr>
              </thead>
              <tbody>
                {r.rows.map((row, i) => (
                  <tr key={i}>
                    <td>{fmtPrice(row.price)}</td>
                    <td className="r">{usd(BigInt(row.browser.pnl), 6)}</td>
                    <td className="r">{usd(BigInt(row.contract.pnl), 6)}</td>
                    <td className="r">{usd(BigInt(row.contract.equity), 6)}</td>
                    <td className={row.same ? "good" : "bad"}>{row.same ? "11 / 11 equal" : "differs"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type Saved = { name: string; at: number; form: SketchForm; moveBps: number };
const SAVED_KEY = storageKey("sketches");

function loadSaved(): Saved[] {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "[]") as Saved[];
    return Array.isArray(v) ? v.slice(0, 30) : [];
  } catch {
    return [];
  }
}

export function SavedSketches({ sketch, moveBps, onLoad }: { sketch: Sketch; moveBps: number; onLoad: (f: SketchForm, bps: number) => void }) {
  const [list, setList] = useState<Saved[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  // Local storage exists only in the browser, so it is read after the first render (no hydration mismatch).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setList(loadSaved()), []);
  const write = (next: Saved[]) => {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      setList(next);
      setMsg(null);
    } catch {
      setMsg("This browser refused local storage (private mode or full). Nothing was saved.");
    }
  };
  const save = () => {
    const o = outcomeAt(sketch, priceAt(sketch, moveBps));
    const name = `${sketch.isLong ? "Long" : "Short"} ${usd(sketch.notional, 0)} / ${usd(sketch.margin, 0)} at ${(moveBps / 100).toFixed(2)} % (${pct(o.pnlOfMarginPpm, 1, true)})`;
    write([{ name, at: Date.now(), form: formOf(sketch), moveBps }, ...list].slice(0, 30));
  };
  return (
    <div style={{ display: "grid", gap: 12 }} data-testid="saved">
      <p className="small">Saved sketches stay in this browser&apos;s local storage only. They are never uploaded; clearing site data removes them.</p>
      <div>
        <button type="button" className="btn small primary" onClick={save} data-testid="save-sketch">
          Save this sketch here
        </button>
      </div>
      {msg ? <p className="alert">{msg}</p> : null}
      {list.length === 0 ? <p className="tiny">Nothing saved in this browser yet.</p> : null}
      <ul className="rows">
        {list.map((s, i) => (
          <li key={s.at + i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0" }}>
            <button type="button" className="small" style={{ textAlign: "left", flex: 1, minWidth: 0, cursor: "pointer" }} onClick={() => onLoad(s.form, s.moveBps)}>
              {s.name}
              <span className="tiny"> · {new Date(s.at).toLocaleString()}</span>
            </button>
            <button type="button" className="iconbtn" aria-label="Delete" onClick={() => write(list.filter((_, k) => k !== i))}>
              <TrashIcon size={14} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const empty: never[] = [];
export function RequestLog() {
  const list = useSyncExternalStore(subscribe, netEntries, () => empty);
  const fetches = list.filter((e) => e.kind === "fetch");
  const carrying = fetches.filter((e) => e.carries);
  const unasked = carrying.filter((e) => !e.declared);
  return (
    <div style={{ display: "grid", gap: 10 }} data-testid="request-log">
      <p className="small">
        Every request this page has made since it opened, checked for your order&apos;s numbers (as typed and as contract-call words). Expected: the venue&apos;s market and
        account reads, chain status, the contract check only if you pressed it, and orders you signed (sent straight to the venue, never to this site).
      </p>
      <p className={unasked.length ? "bad" : "good"} data-testid="request-verdict">
        {fetches.length} requests · {carrying.length} carried your numbers{carrying.length ? ` (${carrying.length - unasked.length} by your own action)` : ""}
        {unasked.length ? ` · ${unasked.length} unexpected` : ""}
      </p>
      <ul className="netlog">
        {list.slice(0, 60).map((e) => (
          <li key={e.id}>
            <span className="tiny">{e.kind === "fetch" ? e.method : "asset"}</span>
            <span className="u" title={e.url}>
              {e.url.replace(/^https?:\/\/[^/]+/, (h) => (typeof window !== "undefined" && h.endsWith(window.location.host) ? "" : h))}
            </span>
            <span className={e.carries ? "bad" : "faint"}>{e.carries ? (e.declared ? "yours, you asked" : "carries your numbers") : e.bytes ? `${e.bytes} B` : "no body"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

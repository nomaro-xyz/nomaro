"use client";

import { useState } from "react";
import { CHAIN, explorerAddress, explorerLogs, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, TEST_FEEDS, sealLive } from "@/config/contracts";
import { feedByAddress } from "@/config/feeds";
import { useJson } from "@/lib/useJson";
import { pct, price as fmtPrice, usd, usdSigned } from "@/lib/margin/units";
import { RevealPanel } from "@/components/seals/RevealPanel";

type SealView = {
  id: number;
  sealer: string;
  feed: string;
  commitment: string;
  checkAt: number;
  sealedBlock: number;
  sealedTx: string;
  status: "sealed" | "due" | "revealed" | "lapsed";
  reveal: null | {
    tx: string;
    sketch: { isLong: boolean; entryPrice: string; notional: string; margin: string };
    roundId: string;
    roundUpdatedAt: number;
    price: string;
    pnl: string;
    equity: string;
    pnlOfMarginPpm: string;
    liquidated: boolean;
  };
};
type View = { deployed: boolean; seals: SealView[]; counts: { Sealed: number; Revealed: number }; sealers: { address: string; sealed: number; revealed: number; lapsed: number; open: number }[]; scanned: { fromBlock: number; toBlock: number; gaps: [number, number][] } | null };

const feedName = (a: string) => feedByAddress(a)?.description ?? TEST_FEEDS.find((f) => f.feed.toLowerCase() === a.toLowerCase())?.description ?? shortAddress(a);
const STATUS: Record<SealView["status"], string> = { sealed: "Sealed, waiting", due: "Due for reveal", revealed: "Revealed", lapsed: "Lapsed, not revealed" };

export function SealsBoard() {
  const [n, setN] = useState(0);
  const { data, error, loading } = useJson<View>(`/api/seals?r=${n}`, 30_000);
  return (
    <div className="cgrid2">
      <div style={{ display: "grid", gap: 8, minWidth: 0, alignContent: "start" }}>
        <div className="tpanel" style={{ padding: 16, display: "flex", gap: 24, flexWrap: "wrap" }} data-testid="seals-stats">
          <div className="stat" style={{ padding: 0 }}>
            <span className="v" data-testid="count-sealed">{data?.deployed ? data.counts.Sealed : "—"}</span>
            <span className="tiny">Sealed (events)</span>
          </div>
          <div className="stat" style={{ padding: 0 }}>
            <span className="v" data-testid="count-revealed">{data?.deployed ? data.counts.Revealed : "—"}</span>
            <span className="tiny">Revealed</span>
          </div>
          <div className="stat" style={{ padding: 0 }}>
            <span className="v">{data?.deployed ? data.seals.filter((s) => s.status === "lapsed").length : "—"}</span>
            <span className="tiny">Lapsed (30 days passed, never revealed)</span>
          </div>
          <div style={{ marginLeft: "auto", display: "grid", gap: 4, alignContent: "start" }} className="tiny">
            {sealLive() ? (
              <>
                <a href={explorerAddress(CONTRACTS.seal)} target="_blank" rel="noreferrer">
                  NomaroSketchSeal {shortAddress(CONTRACTS.seal)} ↗
                </a>
                <a href={explorerLogs(CONTRACTS.seal)} target="_blank" rel="noreferrer">
                  Event list on the explorer ↗
                </a>
              </>
            ) : (
              <span>NomaroSketchSeal is not deployed yet. The list fills from its events once it is.</span>
            )}
            {data?.scanned ? <span>Scanned blocks {data.scanned.fromBlock.toLocaleString("en-US")}–{data.scanned.toBlock.toLocaleString("en-US")}{data.scanned.gaps.length ? `, ${data.scanned.gaps.length} unread ranges` : ", no gaps"}</span> : null}
          </div>
        </div>
        <div className="tpanel">
          <div className="ttabs">
            <button type="button" role="tab" aria-selected="true">
              All seals
            </button>
          </div>
          <div className="scrollx">
            <table className="tbl" data-testid="seals-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Sealer</th>
                  <th>Feed</th>
                  <th>Check time (UTC)</th>
                  <th>State</th>
                  <th className="r">Settled at</th>
                  <th className="r">PnL</th>
                  <th className="r">Of margin</th>
                </tr>
              </thead>
              <tbody>
                {(data?.seals ?? []).map((s) => (
                  <tr key={s.id} data-testid={`seal-${s.id}`}>
                    <td>
                      <a href={explorerTx(s.sealedTx)} target="_blank" rel="noreferrer">
                        {s.id}
                      </a>
                    </td>
                    <td>{shortAddress(s.sealer)}</td>
                    <td>{feedName(s.feed)}</td>
                    <td>{new Date(s.checkAt * 1000).toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td>
                      <span className={`chip ${s.status === "revealed" ? "good" : s.status === "lapsed" ? "bad" : ""}`}>{STATUS[s.status]}</span>
                    </td>
                    <td className="r">{s.reveal ? fmtPrice(BigInt(s.reveal.price)) : "hidden"}</td>
                    <td className={`r ${s.reveal ? (BigInt(s.reveal.pnl) < 0n ? "bad" : "good") : ""}`}>{s.reveal ? usdSigned(BigInt(s.reveal.pnl)) : "hidden"}</td>
                    <td className="r">{s.reveal ? `${pct(BigInt(s.reveal.pnlOfMarginPpm), 1, true)}${s.reveal.liquidated ? " · liq" : ""}` : "hidden"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {loading && !data ? <p className="small" style={{ padding: 14 }}>Reading the contract&apos;s events…</p> : null}
          {error ? <p className="alert" style={{ padding: 14 }}>{error}</p> : null}
          {data && data.seals.length === 0 ? <p className="small" style={{ padding: 14 }} data-testid="seals-empty">{data.deployed ? "No seals yet." : "No contract yet, so no seals. You can still dry-run a seal in the cockpit."}</p> : null}
          <p className="tiny" style={{ padding: "4px 14px 14px" }}>
            Revealed sizes: {data?.seals.filter((s) => s.reveal).map((s) => `#${s.id} ${usd(BigInt(s.reveal!.sketch.notional), 0)}`).join(", ") || "none"}. A sealed row shows only its hash until its owner reveals it. A sealed plan is a record, not a trade; trades happen on the venue.
          </p>
        </div>
        {data?.sealers.length ? (
          <div className="tpanel">
            <div className="ttabs">
              <button type="button" role="tab" aria-selected="true">
                Per sealer
              </button>
            </div>
            <div className="scrollx">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Sealer</th>
                    <th className="r">Sealed</th>
                    <th className="r">Revealed</th>
                    <th className="r">Lapsed</th>
                    <th className="r">Open</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sealers.map((s) => (
                    <tr key={s.address}>
                      <td>{shortAddress(s.address)}</td>
                      <td className="r">{s.sealed}</td>
                      <td className="r">{s.revealed}</td>
                      <td className="r">{s.lapsed}</td>
                      <td className="r">{s.open}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="tiny" style={{ padding: 14 }}>A trader who reveals only the good tests shows lapsed seals here. That is the point of sealing first.</p>
          </div>
        ) : null}
      </div>
      <div className="tpanel" style={{ alignSelf: "start" }}>
        <div className="ttabs">
          <button type="button" role="tab" aria-selected="true">
            Reveal
          </button>
        </div>
        <div style={{ padding: 14 }}>
          <RevealPanel onRevealed={() => setN((x) => x + 1)} />
          <p className="tiny" style={{ marginTop: 12 }}>
            Rules: reveal from the check time until 30 days after it; the round must be the first one of the sealed feed updated at or after the check time. Chain: {CHAIN.name}.
          </p>
        </div>
      </div>
    </div>
  );
}

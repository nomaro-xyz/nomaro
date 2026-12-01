"use client";

import { useChain, useFeeds } from "@/components/site/useChain";
import { CONTRACTS, sealLive } from "@/config/contracts";
import { ago, price as fmtPrice } from "@/lib/margin/units";

/* The landing's stats row, with live facts only (no volumes or user counts: Nomaro has none to show). */
export function LiveStats() {
  const { data } = useFeeds(30_000);
  const { data: chain } = useChain();
  const eth = data?.feeds.find((f) => f.id === "ETH");
  const live = data?.feeds.filter((f) => f.answer && !f.stale).length ?? null;
  return (
    <div className="grid4" data-testid="live-stats">
      <div className="stat">
        <span className="v">{eth?.answer ? fmtPrice(BigInt(eth.answer)) : "—"}</span>
        <span className="small">ETH / USD Chainlink round{eth?.updatedAt ? `, ${ago(eth.ageSec ?? 0)} old` : ""}</span>
      </div>
      <div className="stat">
        <span className="v">{data ? `${live} / ${data.feeds.length}` : "—"}</span>
        <span className="small">Reference feeds with a fresh round</span>
      </div>
      <div className="stat">
        <span className="v">0</span>
        <span className="small">Site routes that accept a position sketch</span>
      </div>
      <div className="stat">
        <span className="v num">{chain?.block ? chain.block.toLocaleString("en-US") : "—"}</span>
        <span className="small">{sealLive() ? `Robinhood Chain head · seal contract ${CONTRACTS.seal.slice(0, 8)}…` : "Robinhood Chain head block · seal contract not deployed yet"}</span>
      </div>
    </div>
  );
}

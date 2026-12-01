"use client";

import { useChain } from "@/components/site/useChain";
import { CONTRACTS, sealLive } from "@/config/contracts";
import { useMarkets } from "@/components/trade/useTrading";
import { priceText } from "@/components/trade/TradePanels";
import { MarketLogo } from "@/components/trade/MarketLogo";

/* The landing's stats row, with live facts only: read from the venue and the chain at page load, nothing invented. */
export function LiveStats() {
  const { markets, error } = useMarkets();
  const { data: chain } = useChain();
  const eth = markets.find((m) => m.symbol === "ETH");
  return (
    <div className="grid4" data-testid="live-stats">
      <div className="stat">
        <span className="v" style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
          <MarketLogo symbol="ETH" size={28} />
          {eth ? `$${priceText(eth.markPrice)}` : "—"}
        </span>
        <span className="small">ETH-PERP mark on Lighter (Robinhood Chain){error ? " · venue unreachable" : ""}</span>
      </div>
      <div className="stat">
        <span className="v">{markets.length ? markets.length : "—"}</span>
        <span className="small">Perp markets live on the venue right now</span>
      </div>
      <div className="stat">
        <span className="v">0</span>
        <span className="small">Keys, signatures or orders sent to this site</span>
      </div>
      <div className="stat">
        <span className="v num">{chain?.block ? chain.block.toLocaleString("en-US") : "—"}</span>
        <span className="small">{sealLive() ? `Robinhood Chain head · seal contract ${CONTRACTS.seal.slice(0, 8)}…` : "Robinhood Chain head block"}</span>
      </div>
    </div>
  );
}

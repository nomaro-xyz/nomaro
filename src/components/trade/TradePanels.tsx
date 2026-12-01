"use client";

import { useEffect, useState } from "react";
import { VENUE, DEFAULT_SLIPPAGE_BPS } from "@/config/venue";
import { useWalletModal } from "@/components/wallet/WalletButton";
import type { Trading } from "@/components/trade/useTrading";
import type { MarketSpec } from "@/lib/venue/scale";
import { liquidationPrice, type PositionIn } from "@/lib/venue/liq";
import { MarketLogo } from "@/components/trade/MarketLogo";

/* Account box (connect / no account / enable trading / ready), positions, open orders and the activity log. */

const n2 = (v: string | number, d = 2) => {
  const x = Number(v);
  return Number.isFinite(x) ? x.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : "—";
};
export const usdText = (v: string | number) => {
  const x = Number(v);
  return Number.isFinite(x) ? `${x < 0 ? "-" : ""}$${n2(Math.abs(x))}` : "—";
};
export const priceText = (v: string | number) => {
  const x = Number(v);
  if (!Number.isFinite(x) || x === 0) return "—";
  return x >= 1000 ? n2(x, 2) : x >= 1 ? n2(x, 4) : x.toPrecision(4);
};

export function positionsIn(t: Trading, markets: MarketSpec[]): PositionIn[] {
  return (t.account?.positions ?? [])
    .filter((p) => Number(p.position) !== 0)
    .map((p) => {
      const m = markets.find((x) => x.marketId === p.marketId);
      return {
        marketId: p.marketId,
        size: Number(p.position) * p.sign,
        entry: Number(p.avgEntryPrice),
        mark: Number(m?.markPrice ?? p.avgEntryPrice),
        maint: (m?.maintenanceMarginFraction ?? 0) / 10_000,
        isolated: p.marginMode === 1,
        allocatedMargin: Number(p.allocatedMargin),
      };
    });
}

export function AccountBox({ t }: { t: Trading }) {
  const { open } = useWalletModal();
  const [ack, setAck] = useState(false);
  const deposit = (
    <a className="btn small" href={VENUE.app} target="_blank" rel="noreferrer" data-testid="venue-deposit">
      Deposit on {VENUE.name} ↗
    </a>
  );
  let body: React.ReactNode;
  if (!t.address) {
    body = (
      <>
        <p className="tiny">Connect the wallet that owns your {VENUE.name} account. Orders are signed in this browser and go straight to the venue.</p>
        <button type="button" className="btn primary small" onClick={open} data-testid="acct-connect">
          Connect wallet
        </button>
      </>
    );
  } else if (t.accountIndex === undefined) {
    body = <p className="tiny">{t.lookupError ? `Could not read the venue: ${t.lookupError}` : "Looking up your venue account…"}</p>;
  } else if (t.accountIndex === null) {
    body = (
      <div data-testid="acct-none" style={{ display: "grid", gap: 8 }}>
        <p className="tiny">
          {VENUE.longName} has no account for this wallet yet. An account appears after a first deposit (minimum 1 {VENUE.collateral}) made on the venue itself. Nomaro never
          holds funds.
        </p>
        {deposit}
      </div>
    );
  } else {
    const a = t.account;
    body = (
      <div style={{ display: "grid", gap: 8 }} data-testid="acct-ready">
        <div className="rows">
          <div className="kv">
            <span>Venue account</span>
            <span className="mono">#{t.accountIndex}</span>
          </div>
          <div className="kv">
            <span>Collateral</span>
            <span data-testid="acct-collateral">{a ? usdText(a.collateral) : "…"}</span>
          </div>
          <div className="kv">
            <span>Account value</span>
            <span>{a ? usdText(a.totalAssetValue) : "…"}</span>
          </div>
          <div className="kv">
            <span>Available</span>
            <span>{a ? usdText(a.availableBalance) : "…"}</span>
          </div>
          <div className="kv">
            <span>Margin used / maintenance</span>
            <span>{a ? `${usdText(a.initialMarginReq)} / ${usdText(a.maintenanceMarginReq)}` : "…"}</span>
          </div>
        </div>
        {a && Number(a.collateral) === 0 ? <p className="tiny">No collateral yet. {deposit}</p> : null}
        {t.keyState === "ready" ? (
          <div style={{ display: "grid", gap: 6 }}>
            <p className="tiny good" data-testid="key-ready">
              Trading enabled · key slot {t.key?.keyIndex} · stored only in this browser
            </p>
            <button type="button" className="btn small" onClick={() => void t.forgetKey()} data-testid="forget-key">
              Forget key in this browser
            </button>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 6 }} data-testid="enable-box">
            {t.keyState === "replaced" ? <p className="alert">The key stored here is no longer the one registered on the venue (replaced or not applied yet). Enable trading again.</p> : null}
            <p className="tiny">
              Enable trading creates a new API key in this browser. Your wallet signs the venue&apos;s own text &quot;Register Lighter Account&quot;; the key is kept in this
              browser&apos;s IndexedDB and never sent to Nomaro. Anyone using this browser profile could trade with it until you forget it here and replace it on the venue.
            </p>
            <label className="tiny" style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} data-testid="enable-ack" /> I understand; trades execute on {VENUE.name} at my own risk.
            </label>
            <button type="button" className="btn primary small" disabled={!ack || !!t.busy} onClick={() => void t.enableTrading()} data-testid="enable-trading">
              {t.busy === "Enable trading" ? "Waiting for wallet and venue…" : "Enable trading"}
            </button>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="tpanel" data-testid="account-box">
      <div className="panel-head">
        <span className="panel-title">Venue account</span>
        <a className="tiny" href={VENUE.app} target="_blank" rel="noreferrer">
          {VENUE.longName} ↗
        </a>
      </div>
      <div style={{ padding: "10px 14px 14px", display: "grid", gap: 8 }}>{body}</div>
    </div>
  );
}

export function PositionsTable({ t, markets, onPick }: { t: Trading; markets: MarketSpec[]; onPick: (marketId: number) => void }) {
  const [slip, setSlip] = useState(DEFAULT_SLIPPAGE_BPS);
  const [confirm, setConfirm] = useState<number | null>(null);
  const list = (t.account?.positions ?? []).filter((p) => Number(p.position) !== 0);
  if (!t.address) return <p className="small">Connect a wallet to see your positions on the venue.</p>;
  if (!t.account) return <p className="small">{t.accountIndex === null ? "No venue account for this wallet." : "Reading the venue account…"}</p>;
  if (!list.length) return <p className="small" data-testid="positions-empty">No open positions on the venue.</p>;
  const ins = positionsIn(t, markets);
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div className="scrollx">
        <table className="tbl" data-testid="positions">
          <thead>
            <tr>
              <th>Market</th>
              <th className="r">Size</th>
              <th className="r">Entry</th>
              <th className="r">Mark</th>
              <th className="r">Value</th>
              <th className="r">Unrealized PnL</th>
              <th className="r">Liq. (venue)</th>
              <th className="r">Liq. (preview)</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((p) => {
              const m = markets.find((x) => x.marketId === p.marketId);
              const mine = liquidationPrice(Number(t.account!.collateral), ins, p.marketId);
              const pnl = Number(p.unrealizedPnl);
              return (
                <tr key={p.marketId} data-testid={`pos-${p.symbol}`}>
                  <td>
                    <button type="button" className="linkish" onClick={() => onPick(p.marketId)} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <MarketLogo symbol={p.symbol} size={18} />
                      {p.symbol}
                    </button>{" "}
                    <span className={p.sign > 0 ? "good" : "bad"}>{p.sign > 0 ? "long" : "short"}</span>
                  </td>
                  <td className="r">{p.position}</td>
                  <td className="r">{priceText(p.avgEntryPrice)}</td>
                  <td className="r">{m ? priceText(m.markPrice) : "—"}</td>
                  <td className="r">{usdText(p.positionValue)}</td>
                  <td className={`r ${pnl < 0 ? "bad" : "good"}`}>{usdText(p.unrealizedPnl)}</td>
                  <td className="r">{Number(p.liquidationPrice) > 0 ? priceText(p.liquidationPrice) : "none"}</td>
                  <td className="r faint">{mine ? priceText(mine) : "none"}</td>
                  <td className="r">
                    {confirm === p.marketId ? (
                      <button type="button" className="btn small danger" disabled={!!t.busy || t.keyState !== "ready"} onClick={() => void t.closePosition(p, slip).then(() => setConfirm(null))} data-testid={`close-confirm-${p.symbol}`}>
                        Confirm close
                      </button>
                    ) : (
                      <button type="button" className="btn small" disabled={t.keyState !== "ready"} onClick={() => setConfirm(p.marketId)} data-testid={`close-${p.symbol}`}>
                        Close
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <label className="tiny" style={{ display: "flex", gap: 8, alignItems: "center" }}>
        Close at market with at most
        <select value={slip} onChange={(e) => setSlip(Number(e.target.value))} className="input" style={{ width: 90, padding: "2px 6px" }}>
          {[25, 50, 100, 200].map((b) => (
            <option key={b} value={b}>
              {b / 100} %
            </option>
          ))}
        </select>
        slippage from the mark (reduce-only).
      </label>
      <p className="tiny">Liquidation (venue) is the venue&apos;s own number and the one that counts. The preview column applies the venue&apos;s published rule to the same data.</p>
    </div>
  );
}

export function OrdersTable({ t, markets, marketIds }: { t: Trading; markets: MarketSpec[]; marketIds: number[] }) {
  const key = marketIds.join(",");
  const { refreshOrders, keyState } = t;
  useEffect(() => {
    if (keyState !== "ready") return;
    void refreshOrders(key ? key.split(",").map(Number) : []);
    const id = setInterval(() => document.visibilityState === "visible" && void refreshOrders(key ? key.split(",").map(Number) : []), 8000);
    return () => clearInterval(id);
  }, [key, keyState, refreshOrders]);
  if (keyState !== "ready") return <p className="small">Open orders are private on the venue: enable trading to read them with your key.</p>;
  if (t.ordersError) return <p className="alert">{t.ordersError}</p>;
  if (!t.orders.length) return <p className="small" data-testid="orders-empty">No open orders in {marketIds.length === 1 ? "this market" : "these markets"}.</p>;
  return (
    <div className="scrollx">
      <table className="tbl" data-testid="orders">
        <thead>
          <tr>
            <th>Market</th>
            <th>Side</th>
            <th className="r">Price</th>
            <th className="r">Size</th>
            <th className="r">Remaining</th>
            <th>Type</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {t.orders.map((o) => (
            <tr key={o.orderIndex} data-testid={`order-${o.orderIndex}`}>
              <td>
                {(() => {
                  const sym = markets.find((m) => m.marketId === o.marketId)?.symbol;
                  return sym ? (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <MarketLogo symbol={sym} size={18} />
                      {sym}
                    </span>
                  ) : (
                    o.marketId
                  );
                })()}
              </td>
              <td className={o.isAsk ? "bad" : "good"}>{o.isAsk ? "sell" : "buy"}</td>
              <td className="r">{priceText(o.price)}</td>
              <td className="r">{o.initialBaseAmount}</td>
              <td className="r">{o.remainingBaseAmount}</td>
              <td>
                {o.type}
                {o.reduceOnly ? " · reduce-only" : ""}
              </td>
              <td className="r">
                <button type="button" className="btn small" disabled={!!t.busy} onClick={() => void t.cancelOrder(o)} data-testid={`cancel-${o.orderIndex}`}>
                  Cancel
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ActivityLog({ t }: { t: Trading }) {
  if (!t.log.length) return <p className="small">Nothing sent yet. Every action you sign shows here with the venue&apos;s answer.</p>;
  return (
    <ul className="netlog" data-testid="activity">
      {t.log.map((a) => (
        <li key={a.at + a.text}>
          <span className="tiny">{new Date(a.at).toLocaleTimeString("en-GB")}</span>
          <span className={`u ${a.kind === "error" ? "bad" : a.kind === "ok" ? "good" : ""}`}>{a.text}</span>
          <span className="faint mono" title={a.txHash}>
            {a.txHash ? `${a.txHash.slice(0, 10)}…` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}

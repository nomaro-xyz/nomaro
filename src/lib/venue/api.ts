import { VENUE } from "@/config/venue";
import type { MarketSpec } from "@/lib/venue/scale";

/*
 * The venue's REST API, called straight from the browser (CORS is open on api.rh.lighter.xyz). Nomaro's own server is
 * not in this path: it never sees the wallet, the API key or a signed transaction. Each builder is a pure function so the
 * exact URLs and form bodies are unit tested.
 */

export class VenueError extends Error {
  constructor(
    message: string,
    public code?: number,
    public status?: number,
  ) {
    super(message);
    this.name = "VenueError";
  }
}

export const url = {
  markets: () => `${VENUE.api}/api/v1/orderBookDetails`,
  fundingRates: () => `${VENUE.api}/api/v1/funding-rates`,
  accountsByL1: (address: string) => `${VENUE.api}/api/v1/accountsByL1Address?l1_address=${encodeURIComponent(address)}`,
  account: (index: number) => `${VENUE.api}/api/v1/account?by=index&value=${index}`,
  apiKeys: (index: number) => `${VENUE.api}/api/v1/apikeys?account_index=${index}&api_key_index=255`,
  nextNonce: (index: number, keyIndex: number) => `${VENUE.api}/api/v1/nextNonce?account_index=${index}&api_key_index=${keyIndex}`,
  activeOrders: (index: number, marketId: number, auth: string) =>
    `${VENUE.api}/api/v1/accountActiveOrders?account_index=${index}&market_id=${marketId}&auth=${encodeURIComponent(auth)}`,
  sendTx: () => `${VENUE.api}/api/v1/sendTx`,
  tx: (hash: string) => `${VENUE.api}/api/v1/tx?by=hash&value=${encodeURIComponent(hash)}`,
};

/** Form body for POST /api/v1/sendTx, the same fields the venue's own app sends. */
export function sendTxBody(txType: number, txInfo: string): URLSearchParams {
  const b = new URLSearchParams();
  b.append("tx_type", String(txType));
  b.append("tx_info", txInfo);
  b.append("price_protection", "true");
  return b;
}

type Fetch = typeof fetch;

/** Reads a venue response; any non-200 `code` becomes a VenueError carrying the venue's own message. */
export async function readVenue<T>(res: Response): Promise<T> {
  let body: unknown = null;
  const text = await res.text();
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    throw new VenueError(res.ok ? "The venue sent an unreadable answer." : `The venue answered HTTP ${res.status}.`, undefined, res.status);
  }
  const o = (body ?? {}) as { code?: number; message?: string };
  if (!res.ok || (typeof o.code === "number" && o.code !== 200 && o.code !== 0)) {
    const msg = (o.message ?? "").trim() || `HTTP ${res.status}`;
    throw new VenueError(`Venue: ${msg}${typeof o.code === "number" ? ` (code ${o.code})` : ""}`, o.code, res.status);
  }
  return body as T;
}

async function getJson<T>(u: string, f: Fetch = fetch, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await f(u, { signal, cache: "no-store" });
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw e;
    throw new VenueError("The venue could not be reached from this browser.");
  }
  return readVenue<T>(res);
}

type RawMarket = {
  market_id: number;
  symbol: string;
  market_type: string;
  status: string;
  size_decimals: number;
  price_decimals: number;
  min_base_amount: string;
  min_quote_amount: string;
  min_initial_margin_fraction: number;
  maintenance_margin_fraction: number;
  closeout_margin_fraction: number;
  taker_fee: string;
  maker_fee: string;
  mark_price?: string;
  index_price?: string;
  last_trade_price?: number;
  daily_price_change?: number;
  daily_quote_token_volume?: number;
  open_interest?: number;
  market_config?: { hidden?: boolean };
};

export function parseMarkets(body: { order_book_details?: RawMarket[] }): MarketSpec[] {
  return (body.order_book_details ?? [])
    .filter((m) => m.market_type === "perp" && m.status === "active" && !m.market_config?.hidden)
    .map((m) => ({
      marketId: m.market_id,
      symbol: m.symbol,
      sizeDecimals: m.size_decimals,
      priceDecimals: m.price_decimals,
      minBaseAmount: m.min_base_amount,
      minQuoteAmount: m.min_quote_amount,
      minInitialMarginFraction: m.min_initial_margin_fraction,
      maintenanceMarginFraction: m.maintenance_margin_fraction,
      closeoutMarginFraction: m.closeout_margin_fraction,
      takerFee: m.taker_fee,
      makerFee: m.maker_fee,
      markPrice: m.mark_price ?? "0",
      indexPrice: m.index_price ?? "0",
      lastTradePrice: m.last_trade_price ?? 0,
      dailyChange: m.daily_price_change ?? 0,
      dailyVolume: m.daily_quote_token_volume ?? 0,
      openInterest: m.open_interest ?? 0,
      status: m.status,
    }))
    .sort((a, b) => b.dailyVolume - a.dailyVolume);
}

export type FundingRate = { marketId: number; rate: number };
export function parseFunding(body: { funding_rates?: { market_id: number; rate: number }[] }): Map<number, number> {
  const m = new Map<number, number>();
  for (const r of body.funding_rates ?? []) m.set(r.market_id, r.rate);
  return m;
}

export type VenuePosition = {
  marketId: number;
  symbol: string;
  sign: number;
  position: string;
  avgEntryPrice: string;
  positionValue: string;
  unrealizedPnl: string;
  realizedPnl: string;
  liquidationPrice: string;
  initialMarginFraction: string;
  marginMode: number;
  allocatedMargin: string;
  openOrderCount: number;
};

export type VenueAccount = {
  index: number;
  l1Address: string;
  collateral: string;
  availableBalance: string;
  totalAssetValue: string;
  initialMarginReq: string;
  maintenanceMarginReq: string;
  positions: VenuePosition[];
};

type RawPosition = {
  market_id: number;
  symbol: string;
  sign: number;
  position: string;
  avg_entry_price: string;
  position_value: string;
  unrealized_pnl: string;
  realized_pnl: string;
  liquidation_price: string;
  initial_margin_fraction: string;
  margin_mode: number;
  allocated_margin: string;
  open_order_count: number;
};

export function parseAccount(body: { accounts?: Record<string, unknown>[] }): VenueAccount | null {
  const a = body.accounts?.[0] as Record<string, unknown> | undefined;
  if (!a) return null;
  const s = (k: string) => (typeof a[k] === "string" ? (a[k] as string) : "0");
  return {
    index: Number(a.index),
    l1Address: String(a.l1_address ?? ""),
    collateral: s("collateral"),
    availableBalance: s("available_balance"),
    totalAssetValue: s("total_asset_value"),
    initialMarginReq: s("cross_initial_margin_requirement"),
    maintenanceMarginReq: s("cross_maintenance_margin_requirement"),
    positions: ((a.positions as RawPosition[]) ?? [])
      .filter((p) => Number(p.position) !== 0 || p.open_order_count > 0)
      .map((p) => ({
        marketId: p.market_id,
        symbol: p.symbol,
        sign: p.sign,
        position: p.position,
        avgEntryPrice: p.avg_entry_price,
        positionValue: p.position_value,
        unrealizedPnl: p.unrealized_pnl,
        realizedPnl: p.realized_pnl,
        liquidationPrice: p.liquidation_price,
        initialMarginFraction: p.initial_margin_fraction,
        marginMode: p.margin_mode,
        allocatedMargin: p.allocated_margin,
        openOrderCount: p.open_order_count,
      })),
  };
}

export type VenueOrder = {
  orderIndex: string;
  clientOrderIndex: string;
  marketId: number;
  isAsk: boolean;
  price: string;
  initialBaseAmount: string;
  remainingBaseAmount: string;
  type: string;
  reduceOnly: boolean;
  timestamp: number;
};

export function parseOrders(body: { orders?: Record<string, unknown>[] }): VenueOrder[] {
  return (body.orders ?? []).map((o) => ({
    orderIndex: String(o.order_index ?? o.order_id ?? ""),
    clientOrderIndex: String(o.client_order_index ?? ""),
    marketId: Number(o.market_index ?? o.market_id ?? 0),
    isAsk: Boolean(o.is_ask),
    price: String(o.price ?? ""),
    initialBaseAmount: String(o.initial_base_amount ?? ""),
    remainingBaseAmount: String(o.remaining_base_amount ?? ""),
    type: String(o.type ?? ""),
    reduceOnly: Boolean(o.reduce_only),
    timestamp: Number(o.timestamp ?? 0),
  }));
}

export const venue = {
  markets: (f?: Fetch, s?: AbortSignal) => getJson<{ order_book_details?: RawMarket[] }>(url.markets(), f, s).then(parseMarkets),
  funding: (f?: Fetch, s?: AbortSignal) => getJson<{ funding_rates?: { market_id: number; rate: number }[] }>(url.fundingRates(), f, s).then(parseFunding),
  /** null when the venue has no account for this wallet yet (code 21100). */
  async accountIndexFor(address: string, f?: Fetch): Promise<number | null> {
    try {
      const b = await getJson<{ sub_accounts?: { index: number; account_type?: number }[] }>(url.accountsByL1(address), f);
      const main = (b.sub_accounts ?? []).find((a) => (a.account_type ?? 0) === 0) ?? b.sub_accounts?.[0];
      return main ? Number(main.index) : null;
    } catch (e) {
      if (e instanceof VenueError && e.code === 21100) return null;
      throw e;
    }
  },
  account: (index: number, f?: Fetch) => getJson<{ accounts?: Record<string, unknown>[] }>(url.account(index), f).then(parseAccount),
  apiKeys: (index: number, f?: Fetch) =>
    getJson<{ api_keys?: { api_key_index: number; public_key: string }[] }>(url.apiKeys(index), f).then((b) => b.api_keys ?? []),
  nextNonce: (index: number, keyIndex: number, f?: Fetch) => getJson<{ nonce: number }>(url.nextNonce(index, keyIndex), f).then((b) => Number(b.nonce)),
  activeOrders: (index: number, marketId: number, auth: string, f?: Fetch) =>
    getJson<{ orders?: Record<string, unknown>[] }>(url.activeOrders(index, marketId, auth), f).then(parseOrders),
  async sendTx(txType: number, txInfo: string, f: Fetch = fetch): Promise<{ txHash: string }> {
    let res: Response;
    try {
      res = await f(url.sendTx(), { method: "POST", body: sendTxBody(txType, txInfo) });
    } catch {
      throw new VenueError("The venue could not be reached; the order was not sent.");
    }
    const b = await readVenue<{ tx_hash?: string }>(res);
    return { txHash: b.tx_hash ?? "" };
  },
};

/** First usable key index: the proposed one if free, else the first free index from 4 up (skipping the reserved 157). */
export function pickKeyIndex(taken: number[], preferred: number, reserved: Set<number>): number | null {
  const used = new Set(taken);
  if (!used.has(preferred) && !reserved.has(preferred) && preferred >= 4 && preferred <= 254) return preferred;
  for (let i = 4; i <= 254; i++) if (!used.has(i) && !reserved.has(i)) return i;
  return null;
}

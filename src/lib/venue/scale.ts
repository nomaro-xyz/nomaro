/*
 * Decimal strings <-> the venue's integers. A market quotes size with `size_decimals` and price with `price_decimals`;
 * signed orders carry BaseAmount = size x 10^size_decimals and Price = price x 10^price_decimals (uint32). Everything is
 * BigInt over decimal strings, never floats, so what the ticket shows is exactly what gets signed.
 *
 * Rounding rules (never worse for the trader than what was typed):
 *   size: down to the size step (never more than typed);
 *   limit price: buy rounds down, sell rounds up;
 *   market worst price: mark x (1 +/- slippage), buy rounds down, sell rounds up (stays inside the slippage).
 */

export type MarketSpec = {
  marketId: number;
  symbol: string;
  sizeDecimals: number;
  priceDecimals: number;
  /** decimal strings, as the venue sends them */
  minBaseAmount: string;
  minQuoteAmount: string;
  /** basis points of 10000 (500 = 5 %) */
  minInitialMarginFraction: number;
  maintenanceMarginFraction: number;
  closeoutMarginFraction: number;
  takerFee: string;
  makerFee: string;
  markPrice: string;
  indexPrice: string;
  lastTradePrice: number;
  dailyChange: number;
  dailyVolume: number;
  openInterest: number;
  status: string;
};

export const U32_MAX = 4_294_967_295n;

/** "12.345" -> 12345n at 3 decimals. Returns null for anything that is not a plain non-negative decimal. */
export function toUnits(text: string, decimals: number, mode: "down" | "up" = "down"): bigint | null {
  const t = text.trim();
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(t)) return null;
  const [w, f = ""] = t.split(".");
  const whole = BigInt(w || "0");
  const kept = f.slice(0, decimals).padEnd(decimals, "0");
  let v = whole * 10n ** BigInt(decimals) + BigInt(kept || "0");
  const rest = f.slice(decimals);
  if (mode === "up" && /[1-9]/.test(rest)) v += 1n;
  return v;
}

/** 12345n at 3 decimals -> "12.345" (trailing zeros kept to the market's precision). */
export function fromUnits(v: bigint, decimals: number): string {
  const neg = v < 0n;
  const a = neg ? -v : v;
  if (decimals === 0) return `${neg ? "-" : ""}${a}`;
  const s = a.toString().padStart(decimals + 1, "0");
  return `${neg ? "-" : ""}${s.slice(0, -decimals)}.${s.slice(-decimals)}`;
}

export const maxLeverage = (m: Pick<MarketSpec, "minInitialMarginFraction">) => (m.minInitialMarginFraction > 0 ? 10_000 / m.minInitialMarginFraction : 0);

/** Leverage -> initial margin fraction (basis points), rounded up so the leverage is never above what was asked, and never below the market minimum. */
export function imfForLeverage(leverage: number, m: Pick<MarketSpec, "minInitialMarginFraction">): number | null {
  if (!Number.isFinite(leverage) || leverage < 1) return null;
  const imf = Math.ceil(10_000 / leverage - 1e-9);
  return Math.max(imf, m.minInitialMarginFraction);
}

export type Side = "buy" | "sell";

export type OrderInput = {
  side: Side;
  kind: "market" | "limit";
  /** size in base units as typed, e.g. "0.25" */
  size: string;
  /** limit price as typed; ignored for market orders */
  limitPrice?: string;
  slippageBps?: number;
  reduceOnly?: boolean;
  postOnly?: boolean;
};

export type ScaledOrder = {
  marketId: number;
  baseAmount: bigint;
  price: bigint;
  isAsk: 0 | 1;
  /** quote value at `price` in micro-USD (6 decimals), for the minimum-notional check and the preview */
  quoteMicro: bigint;
};

export type ScaleResult = { ok: true; order: ScaledOrder } | { ok: false; error: string };

/** Worst acceptable price for a market order, in price units. */
export function worstPrice(mark: string, side: Side, slippageBps: number, priceDecimals: number): bigint | null {
  const m = toUnits(mark, priceDecimals + 6);
  if (m === null || m <= 0n) return null;
  const bps = BigInt(Math.round(slippageBps));
  const scaled = side === "buy" ? m * (10_000n + bps) : m * (10_000n - bps);
  const denom = 10_000n * 10n ** 6n;
  // buy: round down (stay inside the slippage); sell: round up.
  const p = side === "buy" ? scaled / denom : (scaled + denom - 1n) / denom;
  return p > 0n ? p : null;
}

export function scaleOrder(m: MarketSpec, o: OrderInput): ScaleResult {
  const base = toUnits(o.size, m.sizeDecimals, "down");
  if (base === null || base <= 0n) return { ok: false, error: `Enter a size above 0 (step ${fromUnits(1n, m.sizeDecimals)} ${m.symbol}).` };
  const minBase = toUnits(m.minBaseAmount, m.sizeDecimals, "up") ?? 0n;
  if (base < minBase) return { ok: false, error: `Minimum size on ${m.symbol} is ${m.minBaseAmount}.` };
  let price: bigint | null;
  if (o.kind === "limit") {
    price = o.limitPrice ? toUnits(o.limitPrice, m.priceDecimals, o.side === "buy" ? "down" : "up") : null;
    if (price === null || price <= 0n) return { ok: false, error: "Enter a limit price above 0." };
  } else {
    price = worstPrice(m.markPrice, o.side, o.slippageBps ?? 50, m.priceDecimals);
    if (price === null) return { ok: false, error: "No mark price from the venue yet." };
  }
  if (price > U32_MAX) return { ok: false, error: "Price is outside what the venue accepts." };
  // quote = base * price, at size_decimals + price_decimals -> micro-USD
  const raw = base * price;
  const shift = m.sizeDecimals + m.priceDecimals - 6;
  const quoteMicro = shift >= 0 ? raw / 10n ** BigInt(shift) : raw * 10n ** BigInt(-shift);
  const minQuote = toUnits(m.minQuoteAmount, 6, "up") ?? 0n;
  if (!o.reduceOnly && quoteMicro < minQuote) return { ok: false, error: `Minimum order value on ${m.symbol} is $${Number(m.minQuoteAmount).toFixed(2)}.` };
  return { ok: true, order: { marketId: m.marketId, baseAmount: base, price, isAsk: o.side === "sell" ? 1 : 0, quoteMicro } };
}

/** Closing a position: the opposite side, the full size, reduce-only, at a market worst price. */
export function closeOrderInput(position: { sign: number; position: string }, slippageBps: number): OrderInput {
  return { side: position.sign > 0 ? "sell" : "buy", kind: "market", size: position.position, slippageBps, reduceOnly: true };
}

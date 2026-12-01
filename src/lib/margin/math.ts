/*
 * The margin math of NomaroSketchSeal / NomaroMarginMath (contracts/src/NomaroMarginMath.sol), line for line, in BigInt.
 * Units: prices 8 decimals, USD 6 decimals (micro-USD), rates parts per million. Every division truncates toward zero, as in
 * Solidity. The browser runs this on every slider move; nothing here touches the network.
 */

export const PPM = 1_000_000n;
export const MAX_MAINT_PPM = 500_000n;
export const MAX_FEE_PPM = 50_000n;
export const MAX_FUNDING_PPM = 1_000_000n;
export const MAX_USD = 10n ** 15n * 10n ** 6n;
export const MAX_PRICE = 10n ** 12n * 10n ** 8n;
/** uint64 ceiling of the contract's struct fields. */
export const U64 = 2n ** 64n - 1n;

export const V_ENTRY = 1n << 0n;
export const V_NOTIONAL = 1n << 1n;
export const V_MARGIN = 1n << 2n;
export const V_MAINT = 1n << 3n;
export const V_FEE = 1n << 4n;
export const V_FUNDING = 1n << 5n;

export type Sketch = {
  isLong: boolean;
  /** 8 decimals */
  entryPrice: bigint;
  /** micro-USD */
  notional: bigint;
  /** micro-USD */
  margin: bigint;
  maintPpm: bigint;
  feePpm: bigint;
  /** paid (+) or received (-), ppm of entry notional over the sketch */
  fundingPpm: bigint;
};

export type Outcome = {
  pnl: bigint;
  exitNotional: bigint;
  fees: bigint;
  funding: bigint;
  equity: bigint;
  maintReq: bigint;
  pnlOfMarginPpm: bigint;
  equityOfMarginPpm: bigint;
  liquidated: boolean;
  liqPrice: bigint;
  hasLiqPrice: boolean;
};

export function validate(s: Sketch): bigint {
  let bits = 0n;
  if (s.entryPrice <= 0n || s.entryPrice > MAX_PRICE || s.entryPrice > U64) bits |= V_ENTRY;
  if (s.notional <= 0n || s.notional > MAX_USD || s.notional > U64) bits |= V_NOTIONAL;
  if (s.margin <= 0n || s.margin > MAX_USD || s.margin > U64) bits |= V_MARGIN;
  if (s.maintPpm < 0n || s.maintPpm > MAX_MAINT_PPM) bits |= V_MAINT;
  if (s.feePpm < 0n || s.feePpm > MAX_FEE_PPM) bits |= V_FEE;
  if (s.fundingPpm > MAX_FUNDING_PPM || s.fundingPpm < -MAX_FUNDING_PPM) bits |= V_FUNDING;
  return bits;
}

export const SKETCH_PROBLEMS: [bigint, string][] = [
  [V_ENTRY, "Entry price must be above 0 (and below one trillion USD)."],
  [V_NOTIONAL, "Position size must be above 0 and at most 18.4 trillion USD."],
  [V_MARGIN, "Margin must be above 0 and at most 18.4 trillion USD."],
  [V_MAINT, "Maintenance margin rate must be between 0 % and 50 %."],
  [V_FEE, "Fee rate must be between 0 % and 5 % per side."],
  [V_FUNDING, "Funding must be between -100 % and +100 % of the position size."],
];

export const problemsOf = (bits: bigint) => SKETCH_PROBLEMS.filter(([b]) => (bits & b) !== 0n).map(([, t]) => t);

export function pnlAt(s: Sketch, price: bigint): bigint {
  const raw = (s.notional * (price - s.entryPrice)) / s.entryPrice;
  return s.isLong ? raw : -raw;
}

export function liquidationPrice(s: Sketch): { price: bigint; exists: boolean } {
  const n = s.notional;
  const entryFee = (n * s.feePpm) / PPM;
  const funding = (n * s.fundingPpm) / PPM;
  const rate = s.feePpm + s.maintPpm;
  let num: bigint;
  let den: bigint;
  if (s.isLong) {
    num = n - s.margin + entryFee + funding;
    den = (n * (PPM - rate)) / PPM;
  } else {
    num = n + s.margin - entryFee - funding;
    den = (n * (PPM + rate)) / PPM;
  }
  if (num <= 0n || den <= 0n) return { price: 0n, exists: false };
  return { price: (num * s.entryPrice) / den, exists: true };
}

/** Full outcome at `price` (8 decimals). Call validate() first; an invalid sketch is the caller's problem, as in Solidity. */
export function outcomeAt(s: Sketch, price: bigint): Outcome {
  const n = s.notional;
  const pnl = pnlAt(s, price);
  const exitNotional = (n * price) / s.entryPrice;
  const fees = (n * s.feePpm) / PPM + (exitNotional * s.feePpm) / PPM;
  const funding = (n * s.fundingPpm) / PPM;
  const equity = s.margin + pnl - fees - funding;
  const maintReq = (exitNotional * s.maintPpm) / PPM;
  const liq = liquidationPrice(s);
  return {
    pnl,
    exitNotional,
    fees,
    funding,
    equity,
    maintReq,
    pnlOfMarginPpm: (pnl * PPM) / s.margin,
    equityOfMarginPpm: (equity * PPM) / s.margin,
    liquidated: equity <= maintReq,
    liqPrice: liq.price,
    hasLiqPrice: liq.exists,
  };
}

/** Price after a move of `bps` basis points from entry (truncated), never below 1 unit. */
export function priceAfterMove(entry: bigint, bps: bigint): bigint {
  const p = (entry * (10_000n + bps)) / 10_000n;
  return p > 0n ? p : 1n;
}

/** Leverage = notional / margin, as a number for display only. */
export const leverageOf = (s: Sketch) => (s.margin > 0n ? Number((s.notional * 100n) / s.margin) / 100 : 0);

/** Every field of an Outcome as a plain string map, used for the contract comparison and tests. */
export function outcomeFields(o: Outcome): Record<string, string> {
  return {
    pnl: o.pnl.toString(),
    exitNotional: o.exitNotional.toString(),
    fees: o.fees.toString(),
    funding: o.funding.toString(),
    equity: o.equity.toString(),
    maintReq: o.maintReq.toString(),
    pnlOfMarginPpm: o.pnlOfMarginPpm.toString(),
    equityOfMarginPpm: o.equityOfMarginPpm.toString(),
    liquidated: String(o.liquidated),
    liqPrice: o.liqPrice.toString(),
    hasLiqPrice: String(o.hasLiqPrice),
  };
}

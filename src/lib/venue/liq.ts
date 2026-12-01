/*
 * Liquidation price preview with the venue's published rule (docs.lighter.xyz, "Liquidations & LLP"):
 *   Account Value = Collateral + sum (mark_i - avgEntry_i) x position_i
 *   Maintenance Margin Req = sum |position_i| x mark_i x M_i
 * Partial liquidation starts when Account Value < Maintenance Margin Req. For one position, with every other position
 * held at its current mark, solving AV(P) = MMR(P) gives
 *   P = (entry x pos - K) / (pos - |pos| x M),
 *   K = Collateral + sum_other (mark - entry) x pos - sum_other |pos| x mark x M.
 * Isolated positions use their allocated margin as the collateral and no other positions.
 * This is a preview; the venue's own liquidation_price (from the account endpoint) is shown next to it and wins.
 * Funding accrual, fees and pending orders are not in the formula, so small differences are expected.
 */

export type PositionIn = {
  marketId: number;
  /** signed size (long > 0, short < 0) */
  size: number;
  entry: number;
  mark: number;
  /** maintenance margin fraction as a rate, e.g. 0.03 */
  maint: number;
  isolated?: boolean;
  allocatedMargin?: number;
};

export function liquidationPrice(collateral: number, positions: PositionIn[], marketId: number): number | null {
  const me = positions.find((p) => p.marketId === marketId && p.size !== 0);
  if (!me) return null;
  let k: number;
  if (me.isolated) {
    k = me.allocatedMargin ?? 0;
  } else {
    k = collateral;
    for (const p of positions) {
      if (p === me || p.size === 0 || p.isolated) continue;
      k += (p.mark - p.entry) * p.size - Math.abs(p.size) * p.mark * p.maint;
    }
  }
  const den = me.size - Math.abs(me.size) * me.maint;
  if (den === 0) return null;
  const price = (me.entry * me.size - k) / den;
  return Number.isFinite(price) && price > 0 ? price : null;
}

/** Position after a fill of `delta` (signed) at `price`, the venue's average-entry rule for adds, entry kept on reduces. */
export function afterFill(size: number, entry: number, delta: number, price: number): { size: number; entry: number } {
  const next = size + delta;
  if (size === 0 || Math.sign(size) === Math.sign(delta)) {
    const total = Math.abs(size) + Math.abs(delta);
    return { size: next, entry: total ? (Math.abs(size) * entry + Math.abs(delta) * price) / total : 0 };
  }
  if (Math.sign(next) === Math.sign(size) || next === 0) return { size: next, entry: next === 0 ? 0 : entry };
  return { size: next, entry: price }; // flipped through zero
}

/** Margin the venue reserves for a position: |size| x mark x initial margin fraction (rate). */
export const initialMargin = (size: number, mark: number, imfRate: number) => Math.abs(size) * mark * imfRate;

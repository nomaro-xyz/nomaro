import { test } from "node:test";
import assert from "node:assert/strict";
import { closeOrderInput, fromUnits, imfForLeverage, maxLeverage, scaleOrder, toUnits, worstPrice, type MarketSpec } from "./scale";

// ETH and AAPL as the venue described them on 1 Dec 2026 (orderBookDetails).
const ETH: MarketSpec = {
  marketId: 0, symbol: "ETH", sizeDecimals: 4, priceDecimals: 2, minBaseAmount: "0.0050", minQuoteAmount: "10.000000",
  minInitialMarginFraction: 200, maintenanceMarginFraction: 120, closeoutMarginFraction: 80, takerFee: "0.0000", makerFee: "0.0000",
  markPrice: "1713.18", indexPrice: "1713.00", lastTradePrice: 1713, dailyChange: 0, dailyVolume: 0, openInterest: 0, status: "active",
};
const AAPL: MarketSpec = { ...ETH, marketId: 10, symbol: "AAPL", minBaseAmount: "0.0200", minInitialMarginFraction: 500, maintenanceMarginFraction: 300, markPrice: "352.11" };

test("toUnits / fromUnits are exact and round as asked", () => {
  assert.equal(toUnits("1.5", 4), 15000n);
  assert.equal(toUnits("0.00009", 4), 0n);
  assert.equal(toUnits("0.00009", 4, "up"), 1n);
  assert.equal(toUnits("1713.185", 2, "down"), 171318n);
  assert.equal(toUnits("1713.185", 2, "up"), 171319n);
  assert.equal(toUnits(".5", 2), 50n);
  for (const bad of ["", "-1", "1e3", "1,5", "abc", "1.2.3"]) assert.equal(toUnits(bad, 2), null, bad);
  assert.equal(fromUnits(171318n, 2), "1713.18");
  assert.equal(fromUnits(5n, 4), "0.0005");
  assert.equal(fromUnits(-150n, 2), "-1.50");
});

test("max leverage = 10000 / min_initial_margin_fraction; leverage -> IMF never exceeds what was asked", () => {
  assert.equal(maxLeverage(ETH), 50);
  assert.equal(maxLeverage(AAPL), 20);
  assert.equal(imfForLeverage(10, ETH), 1000);
  assert.equal(imfForLeverage(3, ETH), 3334); // 2.9994x, not 3.0003x
  assert.equal(imfForLeverage(100, ETH), 200); // clamped to the market maximum
  assert.equal(imfForLeverage(0.5, ETH), null);
});

test("market worst price stays inside the slippage: buy rounds down, sell rounds up", () => {
  assert.equal(worstPrice("1713.18", "buy", 50, 2), 172174n); // 1713.18 * 1.005 = 1721.7459 -> 1721.74
  assert.equal(worstPrice("1713.18", "sell", 50, 2), 170462n); // 1713.18 * 0.995 = 1704.6141 -> 1704.62
  assert.equal(worstPrice("0", "buy", 50, 2), null);
});

test("scaleOrder: limit buy rounds price down and size down, sell rounds price up", () => {
  const b = scaleOrder(ETH, { side: "buy", kind: "limit", size: "0.12349", limitPrice: "1700.999" });
  assert.ok(b.ok);
  assert.equal(b.order.baseAmount, 1234n);
  assert.equal(b.order.price, 170099n);
  assert.equal(b.order.isAsk, 0);
  assert.equal(b.order.quoteMicro, 209902166n); // 0.1234 * 1700.99 = 209.902166
  const s = scaleOrder(ETH, { side: "sell", kind: "limit", size: "0.1", limitPrice: "1700.001" });
  assert.ok(s.ok);
  assert.equal(s.order.price, 170001n);
  assert.equal(s.order.isAsk, 1);
});

test("scaleOrder enforces the venue minimums and refuses junk", () => {
  const tooSmall = scaleOrder(AAPL, { side: "buy", kind: "market", size: "0.01" });
  assert.equal(tooSmall.ok, false);
  assert.match((tooSmall as { error: string }).error, /Minimum size on AAPL is 0.0200/);
  const tinyValue = scaleOrder(ETH, { side: "buy", kind: "limit", size: "0.005", limitPrice: "100" });
  assert.match((tinyValue as { error: string }).error, /Minimum order value/);
  // reduce-only closes are allowed below the minimum value (closing a small remainder)
  assert.equal(scaleOrder(ETH, { side: "sell", kind: "limit", size: "0.005", limitPrice: "100", reduceOnly: true }).ok, true);
  assert.equal(scaleOrder(ETH, { side: "buy", kind: "limit", size: "abc", limitPrice: "100" }).ok, false);
  assert.equal(scaleOrder(ETH, { side: "buy", kind: "limit", size: "1", limitPrice: "" }).ok, false);
  assert.equal(scaleOrder(ETH, { side: "buy", kind: "limit", size: "1", limitPrice: "99999999" }).ok, false); // above uint32 ticks
});

test("the order's example as a ticket: 0.5 ETH at 2000 = $1,000 notional", () => {
  const r = scaleOrder(ETH, { side: "buy", kind: "limit", size: "0.5", limitPrice: "2000" });
  assert.ok(r.ok);
  assert.equal(r.order.baseAmount, 5000n);
  assert.equal(r.order.price, 200000n);
  assert.equal(r.order.quoteMicro, 1000_000000n);
});

test("closing a position: opposite side, full size, reduce-only market", () => {
  assert.deepEqual(closeOrderInput({ sign: 1, position: "0.2279" }, 50), { side: "sell", kind: "market", size: "0.2279", slippageBps: 50, reduceOnly: true });
  assert.equal(closeOrderInput({ sign: -1, position: "3" }, 25).side, "buy");
});

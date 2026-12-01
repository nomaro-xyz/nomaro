import { test } from "node:test";
import assert from "node:assert/strict";
import { liquidationPrice, outcomeAt, priceAfterMove, validate, V_ENTRY, V_FEE, V_MARGIN, type Sketch } from "./math";
import { fixedToString, parseFixed, parsePctToPpm, parsePrice, parseUsd, pct, usd } from "./units";

const example: Sketch = { isLong: true, entryPrice: 2000_00000000n, notional: 1000_000000n, margin: 100_000000n, maintPpm: 0n, feePpm: 0n, fundingPpm: 0n };

test("the order's example: long $1,000, margin $100, -3 % => -$30 = -30 % of margin", () => {
  const o = outcomeAt(example, priceAfterMove(example.entryPrice, -300n));
  assert.equal(o.pnl, -30_000000n);
  assert.equal(o.pnlOfMarginPpm, -300_000n);
  assert.equal(o.equity, 70_000000n);
  assert.equal(usd(o.pnl), "-$30.00");
  assert.equal(pct(o.pnlOfMarginPpm), "-30.00 %");
  assert.equal(o.liquidated, false);
  assert.equal(o.liqPrice, 1800_00000000n);
});

test("the example holds at any entry price", () => {
  for (const e of ["1", "35.91656759", "150.45661831", "407.18573552", "1680.28872244", "70000"]) {
    const s = { ...example, entryPrice: parsePrice(e)! };
    const o = outcomeAt(s, priceAfterMove(s.entryPrice, -300n));
    assert.ok(o.pnl <= -29_999990n && o.pnl >= -30_000010n, `${e}: ${o.pnl}`);
  }
});

test("shrinking the position shrinks the share of margin lost", () => {
  const half = { ...example, notional: 500_000000n };
  assert.equal(outcomeAt(half, 1940_00000000n).pnlOfMarginPpm, -150_000n);
});

test("short mirrors long, fees and funding reduce equity, matches the forge numbers", () => {
  assert.equal(outcomeAt({ ...example, isLong: false }, 1940_00000000n).pnl, 30_000000n);
  const s = { ...example, feePpm: 500n, fundingPpm: 1000n, maintPpm: 5000n };
  const o = outcomeAt(s, 1940_00000000n);
  assert.equal(o.fees, 985_000n);
  assert.equal(o.funding, 1_000000n);
  assert.equal(o.equity, 68_015_000n);
  assert.equal(o.maintReq, 4_850_000n);
  assert.equal(o.liqPrice, 181297134238n); // same value forge reported for NomaroMarginMath
});

test("no liquidation price for a long with margin above notional", () => {
  assert.deepEqual(liquidationPrice({ ...example, margin: 1500_000000n }), { price: 0n, exists: false });
});

test("validation bits", () => {
  assert.equal(validate(example), 0n);
  assert.equal(validate({ ...example, entryPrice: 0n, margin: 0n, feePpm: 60_000n }), V_ENTRY | V_MARGIN | V_FEE);
});

test("text to fixed point without floating point", () => {
  assert.equal(parseUsd("1,000"), 1000_000000n);
  assert.equal(parseUsd("$0.1"), 100000n);
  assert.equal(parsePrice("1680.28872244"), 168028872244n);
  assert.equal(parsePctToPpm("0.5"), 5000n);
  assert.equal(parsePctToPpm("-0.01"), -100n);
  assert.equal(parseFixed("abc", 6), null);
  assert.equal(parseFixed("1.2.3", 6), null);
  assert.equal(fixedToString(-30_000000n, 6), "-30");
  assert.equal(usd(1234_567890n), "$1,234.57");
});

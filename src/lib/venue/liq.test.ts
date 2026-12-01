import { test } from "node:test";
import assert from "node:assert/strict";
import { afterFill, liquidationPrice, type PositionIn } from "./liq";
import fixture from "./liq.fixture.json";

test("single isolated-style position: long and short match the closed form", () => {
  // long 1 @ 2000 with 100 collateral, M = 3 %: (2000 - 100) / 0.97
  const long = liquidationPrice(100, [{ marketId: 0, size: 1, entry: 2000, mark: 2000, maint: 0.03 }], 0)!;
  assert.ok(Math.abs(long - 1900 / 0.97) < 1e-9);
  const short = liquidationPrice(100, [{ marketId: 0, size: -1, entry: 2000, mark: 2000, maint: 0.03 }], 0)!;
  assert.ok(Math.abs(short - 2100 / 1.03) < 1e-9);
  // over-collateralised long: no positive liquidation price
  assert.equal(liquidationPrice(5000, [{ marketId: 0, size: 1, entry: 2000, mark: 2000, maint: 0.03 }], 0), null);
});

test("parity with the venue's own liquidation_price on live accounts (1 Dec 2026 snapshot, within 1 %)", () => {
  const markets = fixture.markets as Record<string, { mark: string; mmf: number }>;
  let checked = 0;
  for (const a of fixture.accounts) {
    const ins: PositionIn[] = a.positions.map((p) => ({
      marketId: p.market_id,
      size: Number(p.position) * p.sign,
      entry: Number(p.avg_entry_price),
      mark: Number(markets[String(p.market_id)].mark),
      maint: markets[String(p.market_id)].mmf / 10_000,
    }));
    for (const p of a.positions) {
      const venue = Number(p.liquidation_price);
      const mine = liquidationPrice(Number(a.collateral), ins, p.market_id);
      if (venue === 0) {
        assert.equal(mine, null, `market ${p.market_id}: venue says none, preview ${mine}`);
      } else {
        assert.ok(mine !== null && Math.abs(mine - venue) / venue < 0.01, `market ${p.market_id}: venue ${venue}, preview ${mine}`);
      }
      checked++;
    }
  }
  assert.ok(checked > 50, `only ${checked} positions checked`);
});

test("afterFill: adds average the entry, reduces keep it, flips restart at the fill price", () => {
  assert.deepEqual(afterFill(1, 2000, 1, 2200), { size: 2, entry: 2100 });
  assert.deepEqual(afterFill(2, 2000, -1, 2500), { size: 1, entry: 2000 });
  assert.deepEqual(afterFill(1, 2000, -1, 2500), { size: 0, entry: 0 });
  assert.deepEqual(afterFill(1, 2000, -3, 2500), { size: -2, entry: 2500 });
  assert.deepEqual(afterFill(0, 0, -0.5, 1713), { size: -0.5, entry: 1713 });
});

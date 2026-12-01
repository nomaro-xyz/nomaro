import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REASONS } from "./reasons";

test("reason bits match NomaroSketchSeal.sol and NomaroMarginMath.sol", () => {
  const sol = readFileSync(new URL("../../../contracts/src/NomaroSketchSeal.sol", import.meta.url), "utf8") + readFileSync(new URL("../../../contracts/src/NomaroMarginMath.sol", import.meta.url), "utf8");
  const found = [...sol.matchAll(/constant (R_[A-Z_]+|V_[A-Z_]+) = 1 << (\d+);/g)].map((m) => [m[1], BigInt(1) << BigInt(m[2])] as const);
  assert.equal(found.length, REASONS.length);
  for (const [name, bit] of found) assert.equal(REASONS.find((r) => r.name === name)?.bit, bit, name);
});

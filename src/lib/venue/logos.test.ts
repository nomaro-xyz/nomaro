import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { LOGO_SYMBOLS, logoKey, marketLogo } from "./logos";

test("venue symbols map to their asset's logo", () => {
  assert.equal(logoKey("AAPL/USDG"), "AAPL");
  assert.equal(logoKey("rhTTEQ/USDG"), "RHTTEQ");
  assert.equal(logoKey("SNDK_DELISTED"), "SNDK");
  assert.equal(marketLogo("ETH"), "/markets/eth.webp");
  assert.equal(marketLogo("eth"), "/markets/eth.webp");
  assert.equal(marketLogo("AAPL/USDG"), "/markets/aapl.webp");
  assert.equal(marketLogo("1000PEPE"), "/markets/1000pepe.webp");
});

test("an unknown symbol falls back to the generic glyph", () => {
  assert.equal(marketLogo("NEWCOIN"), null);
  assert.equal(marketLogo(""), null);
});

test("every manifest entry is a small committed webp", () => {
  assert.ok(LOGO_SYMBOLS.length >= 80, `only ${LOGO_SYMBOLS.length} logos`);
  for (const s of LOGO_SYMBOLS) {
    const path = marketLogo(s)!;
    assert.match(path, /^\/markets\/[a-z0-9]+\.webp$/);
    const file = resolve(process.cwd(), "public", path.slice(1));
    assert.ok(existsSync(file), `${s}: ${file} missing`);
    const size = statSync(file).size;
    assert.ok(size > 200 && size < 40_000, `${s}: ${size} bytes`);
  }
});

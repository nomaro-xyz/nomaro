// The official venue signer shipped in public/signer: pinned hashes match, it runs in Node, and a signed order carries
// exactly the integers the cockpit scaled (no network: nothing is sent).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const dir = new URL("../public/signer/", import.meta.url);
const cfg = readFileSync(new URL("../src/config/venue.ts", import.meta.url), "utf8");
const pinned = (k) => cfg.match(new RegExp(`${k}: "([0-9a-f]{64})"`))[1];
const sha = (b) => createHash("sha256").update(b).digest("hex");

test("signer files match the hashes pinned in src/config/venue.ts", () => {
  assert.equal(sha(readFileSync(new URL("lighter-signer-v1.0.13.wasm", dir))), pinned("wasmSha256"));
  assert.equal(sha(readFileSync(new URL("wasm_exec-go1.26.js", dir))), pinned("runtimeSha256"));
  const sri = createHash("sha256").update(readFileSync(new URL("wasm_exec-go1.26.js", dir))).digest("base64");
  assert.ok(readFileSync(new URL("../src/lib/venue/signer.ts", import.meta.url), "utf8").includes(`sha256-${sri}`), "SRI in signer.ts");
});

test("signer produces a registration text and a well-formed signed create order (not sent)", async () => {
  createRequire(import.meta.url)(fileURLToPath(new URL("wasm_exec-go1.26.js", dir)));
  const go = new globalThis.Go();
  const { instance } = await WebAssembly.instantiate(readFileSync(new URL("lighter-signer-v1.0.13.wasm", dir)), go.importObject);
  go.run(instance);
  for (let i = 0; i < 50 && globalThis._signerVersion !== 2; i++) await new Promise((r) => setTimeout(r, 20));
  const call = async (n, ...a) => { let r = await globalThis[n](...a); if (typeof r === "function") r = await r(); return r; };
  const c = await call("_createClient", randomBytes(64).toString("hex"), 466324, 999999999, 0, 64, false);
  assert.equal(c.pk.length, 80);
  assert.match(c.body, /^Register Lighter Account\n\npubkey: 0x[0-9a-f]{80}\nnonce: 0x0+\naccount index: 0x000000003b9ac9ff\napi key index: 0x0000000000000040\nOnly sign this message for a trusted client!$/);
  await call("_selectClient", 999999999, 466324, 64);
  const o = await call("_signCreateOrder", 999999999, 0, 7, "5000", "200000", 0, 0, 1, 0, "0", -1, 3);
  const info = JSON.parse(o.txInfo);
  assert.equal(info.AccountIndex, 999999999);
  assert.equal(info.ApiKeyIndex, 64);
  assert.equal(info.BaseAmount, 5000);
  assert.equal(info.Price, 200000);
  assert.equal(info.IsAsk, 0);
  assert.equal(info.TimeInForce, 1);
  assert.equal(info.Nonce, 3);
  assert.equal(info.L2TxAttributes, null);
  assert.equal(Buffer.from(info.Sig, "base64").length, 80); // Schnorr signature over the tx hash
  assert.match(o.txHash, /^[0-9a-f]{80}$/);
  const m = await call("_signCreateOrder", 999999999, 0, 8, "10000", "170830", 1, 1, 0, 1, "0", 0, 4);
  const mi = JSON.parse(m.txInfo);
  assert.deepEqual([mi.Type, mi.TimeInForce, mi.OrderExpiry, mi.ReduceOnly, mi.IsAsk], [1, 0, 0, 1, 1]);
  const t = await call("_createAuthToken", 999999999, 64);
  assert.match(t.token, /^\d+:999999999:64:/);
});

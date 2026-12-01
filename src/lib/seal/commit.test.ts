import { test } from "node:test";
import assert from "node:assert/strict";
import { COMMIT_TAG, commitmentOf, parseSecret } from "./commit";

test("commit tag equals keccak256('NOMARO_SKETCH_SEAL_V1') as in the contract", () => {
  assert.equal(COMMIT_TAG, "0xe4a7ce5f35a7118e947d27f6fd269fc765d36b7dd3f8c6e95e44e28067207909");
});

test("commitment equals cast keccak(abi-encode(...)) for the same inputs", () => {
  const c = commitmentOf(
    4663,
    "0x00000000000000000000000000000000004e4d52",
    "0x000000000000000000000000000000000000a11c",
    { isLong: true, entryPrice: 200000000000n, notional: 1000000000n, margin: 100000000n, maintPpm: 5000n, feePpm: 500n, fundingPpm: -1000n },
    `0x${"11".repeat(32)}`,
  );
  assert.equal(c, "0x8bfbe70b8a219b7d1b3912fe641e4b204f5ea6717db592cc503953edc6cfb2f2");
});

test("a seal file must carry a salt, a commitment and a sketch", () => {
  assert.equal(parseSecret("{}"), null);
  assert.equal(parseSecret("not json"), null);
});

// Compares the browser's margin math (src/lib/margin/math.ts) with NomaroSketchSeal.previewMany() on a chain, field by field,
// for N random sketches (seeded, so a failure can be replayed) and 9 prices each.
//   PARITY_RPC=<rpc> [PARITY_SEAL=<deployed address>] npx tsx scripts/math-parity.mts [N]
// Without PARITY_SEAL the compiled runtime code of this build is placed at a throwaway address (eth_call state override).
import { decodeFunctionResult, encodeFunctionData, type Abi } from "viem";
import ART from "../src/lib/contracts/artifacts.json" with { type: "json" };
import { outcomeAt, outcomeFields, priceAfterMove, validate, type Sketch } from "../src/lib/margin/math";

const RPC = process.env.PARITY_RPC || "https://robinhood-rpc.publicnode.com";
const SEAL = process.env.PARITY_SEAL || "0x00000000000000000000000000000000004e4d52";
const N = Number(process.argv[2] ?? 100);
const ABI = ART.contracts.NomaroSketchSeal.abi as Abi;

let seed = 0x9e3779b9;
const rnd = () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 2 ** 32;
};
const big = (lo: number, hi: number) => BigInt(Math.floor(lo + rnd() * (hi - lo)));

function sketch(): Sketch {
  const entry = big(1e6, 1e14); // $0.01 .. $1,000,000
  const notional = big(1e6, 1e13); // $1 .. $10,000,000
  return {
    isLong: rnd() < 0.5,
    entryPrice: entry,
    notional,
    margin: notional / big(1, 101) + 1n,
    maintPpm: big(0, 60_000),
    feePpm: big(0, 2_000),
    fundingPpm: big(-20_000, 20_000),
  };
}

let bad = 0;
for (let i = 0; i < N; i++) {
  const s = sketch();
  if (validate(s) !== 0n) continue;
  const prices = [-5000n, -1500n, -300n, -1n, 0n, 1n, 300n, 1500n, 5000n].map((b) => priceAfterMove(s.entryPrice, b));
  const data = encodeFunctionData({ abi: ABI, functionName: "previewMany", args: [{ ...s, maintPpm: Number(s.maintPpm), feePpm: Number(s.feePpm), fundingPpm: Number(s.fundingPpm) }, prices] });
  const params: unknown[] = [{ to: SEAL, data }, "latest"];
  if (!process.env.PARITY_SEAL) params.push({ [SEAL]: { code: ART.contracts.NomaroSketchSeal.runtime } });
  const res = (await (await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params }) })).json()) as { result?: `0x${string}`; error?: unknown };
  if (!res.result) {
    console.log("RPC error", JSON.stringify(res.error));
    bad++;
    continue;
  }
  const out = decodeFunctionResult({ abi: ABI, functionName: "previewMany", data: res.result }) as readonly Record<string, unknown>[];
  prices.forEach((p, k) => {
    const b = outcomeFields(outcomeAt(s, p));
    for (const f of Object.keys(b))
      if (b[f] !== String(out[k][f])) {
        bad++;
        console.log(`MISMATCH sketch ${i} price ${p} field ${f}: browser ${b[f]} contract ${String(out[k][f])}`);
      }
  });
}
console.log(bad ? `PARITY FAILED: ${bad} differences` : `PARITY OK: ${N} sketches x 9 prices, 11 fields each, identical`);
process.exit(bad ? 1 : 0);

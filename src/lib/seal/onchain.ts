"use client";

import { decodeFunctionResult, encodeFunctionData } from "viem";
import { CHAIN } from "@/config/brand";
import { CONTRACTS, OVERRIDE_ADDRESS, sealLive } from "@/config/contracts";
import { FEED_ABI, SEAL_ABI, SEAL_RUNTIME } from "@/lib/abi";
import { rpcBatchLoose, rpcCall } from "@/lib/client";
import { declareNext } from "@/lib/netlog";
import { outcomeFields, type Outcome, type Sketch } from "@/lib/margin/math";
import { sketchArg } from "@/lib/seal/commit";

/*
 * Calls to NomaroSketchSeal that the browser makes itself.
 * - Before deployment the compiled runtime code (this build's) is placed at a throwaway address with an eth_call state
 *   override, so the check and the dry runs work today. Nothing is written anywhere.
 * - These calls go straight from the browser to a public Robinhood Chain RPC (the configured one, then the public fallback),
 *   never through this site's server, because the contract check carries the sketch's numbers.
 */

const PUBLIC = [CHAIN.rpc, CHAIN.fallbackRpc].filter((u, i, a) => a.indexOf(u) === i);

export const sealAddress = (): `0x${string}` => (sealLive() ? (CONTRACTS.seal as `0x${string}`) : OVERRIDE_ADDRESS);
const override = () => (sealLive() ? undefined : { [OVERRIDE_ADDRESS]: { code: SEAL_RUNTIME } });

export type CallResult = { data: `0x${string}`; endpoint: string } | { revert: string | null; endpoint: string };

/** eth_call against the seal contract (or its code at the throwaway address) straight to a public RPC. */
export async function sealCall(data: `0x${string}`, from?: string, reason?: string): Promise<CallResult> {
  let last: unknown = null;
  for (const url of PUBLIC) {
    try {
      if (reason) declareNext(reason);
      const params: unknown[] = [{ to: sealAddress(), data, ...(from ? { from } : {}) }, "latest"];
      const o = override();
      if (o) params.push(o);
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params }) });
      const body = (await res.json()) as { result?: `0x${string}`; error?: { message?: string; data?: unknown } };
      if (body.error) {
        const d = typeof body.error.data === "string" ? body.error.data : null;
        if (/revert/i.test(body.error.message ?? "") || d) return { revert: d, endpoint: url };
        throw new Error(body.error.message ?? "RPC error");
      }
      if (typeof body.result === "string") return { data: body.result, endpoint: url };
      throw new Error("malformed answer");
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error("No public RPC answered.");
}

export type Comparison = { rows: { price: bigint; browser: Record<string, string>; contract: Record<string, string>; same: boolean }[]; endpoint: string; target: string; deployed: boolean };

/** Runs previewMany(sketch, prices) on the contract and compares every field with the browser's own result. */
export async function compareWithContract(sketch: Sketch, prices: bigint[], browser: Outcome[]): Promise<Comparison> {
  const data = encodeFunctionData({ abi: SEAL_ABI, functionName: "previewMany", args: [sketchArg(sketch), prices] });
  const r = await sealCall(data, undefined, "You pressed the contract check: this call carries the sketch to a public RPC.");
  if ("revert" in r) throw new Error("The contract refused the sketch (invalid input).");
  const out = decodeFunctionResult({ abi: SEAL_ABI, functionName: "previewMany", data: r.data }) as readonly Record<string, unknown>[];
  const rows = prices.map((price, i) => {
    const c = out[i];
    const contract: Record<string, string> = {};
    for (const k of Object.keys(outcomeFields(browser[i]))) contract[k] = String(c[k]);
    const b = outcomeFields(browser[i]);
    return { price, browser: b, contract, same: Object.keys(b).every((k) => b[k] === contract[k]) };
  });
  return { rows, endpoint: r.endpoint, target: sealAddress(), deployed: sealLive() };
}

type RoundRow = { roundId: bigint; answer: bigint; updatedAt: bigint };

async function readRound(feed: string, id: bigint): Promise<RoundRow | null> {
  try {
    const raw = await rpcCall<`0x${string}`>("eth_call", [{ to: feed, data: encodeFunctionData({ abi: FEED_ABI, functionName: "getRoundData", args: [id] }) }, "latest"]);
    const [rid, answer, , updatedAt] = decodeFunctionResult({ abi: FEED_ABI, functionName: "getRoundData", data: raw }) as readonly [bigint, bigint, bigint, bigint, bigint];
    return updatedAt > 0n ? { roundId: rid, answer, updatedAt } : null;
  } catch {
    return null;
  }
}

/**
 * The first round of `feed` updated at or after `checkAt`: binary search over the aggregator round number inside the latest
 * phase (round id = phase << 64 | n). Returns null when no round has reached the check time yet.
 */
export async function firstRoundAfter(feed: string, checkAt: number): Promise<RoundRow | null> {
  const raw = await rpcCall<`0x${string}`>("eth_call", [{ to: feed, data: encodeFunctionData({ abi: FEED_ABI, functionName: "latestRoundData" }) }, "latest"]);
  const [latest, , , upd] = decodeFunctionResult({ abi: FEED_ABI, functionName: "latestRoundData", data: raw }) as readonly [bigint, bigint, bigint, bigint, bigint];
  if (upd < BigInt(checkAt)) return null;
  const phase = latest >> 64n;
  let lo = 1n;
  let hi = latest & ((1n << 64n) - 1n);
  while (lo < hi) {
    const mid = (lo + hi) / 2n;
    const r = await readRound(feed, (phase << 64n) | mid);
    if (r && r.updatedAt >= BigInt(checkAt)) hi = mid;
    else lo = mid + 1n;
  }
  return readRound(feed, (phase << 64n) | lo);
}

/** Many feed reads at once through the site's read path (relay first). */
export const feedBatch = rpcBatchLoose;

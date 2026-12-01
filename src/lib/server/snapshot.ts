import "server-only";
import { CONTRACTS, sealLive } from "@/config/contracts";
import { rpcBatch } from "@/lib/server/chainread";

/* Light live facts for every page: head block and its time, gas price, and whether the seal contract has code. */

export type ChainSnapshot = {
  block: number | null;
  time: number | null;
  gasPriceWei: string | null;
  sealCode: boolean | null;
  readAt: number;
};

export async function readSnapshot(): Promise<ChainSnapshot> {
  const calls = [
    { method: "eth_getBlockByNumber", params: ["latest", false] },
    { method: "eth_gasPrice", params: [] },
    ...(sealLive() ? [{ method: "eth_getCode", params: [CONTRACTS.seal, "latest"] }] : []),
  ];
  const r = await rpcBatch<unknown>(calls).catch(() => calls.map(() => null));
  const blk = r[0] as { number?: string; timestamp?: string } | null;
  return {
    block: blk?.number ? Number(BigInt(blk.number)) : null,
    time: blk?.timestamp ? Number(BigInt(blk.timestamp)) : null,
    gasPriceWei: typeof r[1] === "string" ? BigInt(r[1]).toString() : null,
    sealCode: sealLive() ? typeof r[2] === "string" && (r[2] as string).length > 2 : null,
    readAt: Date.now(),
  };
}

import "server-only";
import { decodeFunctionResult, encodeFunctionData } from "viem";
import { FEEDS, type Feed } from "@/config/feeds";
import { TEST_FEEDS } from "@/config/contracts";
import { FEED_ABI } from "@/lib/abi";
import { rpcBatch } from "@/lib/server/chainread";

/*
 * Latest Chainlink rounds of the reference feeds, read in one JSON-RPC batch with the head block. No visitor input is ever
 * part of this request: the list of feeds is fixed in src/config/feeds.ts.
 */

export type FeedRead = {
  id: string;
  label: string;
  kind: Feed["kind"];
  feed: string;
  description: string;
  decimals: number;
  roundId: string | null;
  /** answer with the feed's decimals, as a decimal string */
  answer: string | null;
  updatedAt: number | null;
  ageSec: number | null;
  stale: boolean;
  staleAfterSec: number;
};

export type FeedsSnapshot = { block: number | null; blockTime: number | null; feeds: FeedRead[]; readAt: number };

const LATEST = encodeFunctionData({ abi: FEED_ABI, functionName: "latestRoundData" });

export const allFeeds = (): Feed[] => [...FEEDS, ...TEST_FEEDS];

export async function readFeeds(): Promise<FeedsSnapshot> {
  const list = allFeeds();
  const calls = [{ method: "eth_getBlockByNumber", params: ["latest", false] }, ...list.map((f) => ({ method: "eth_call", params: [{ to: f.feed, data: LATEST }, "latest"] }))];
  const r = await rpcBatch<unknown>(calls).catch(() => calls.map(() => null));
  const head = r[0] as { number?: string; timestamp?: string } | null;
  const blockTime = head?.timestamp ? Number(BigInt(head.timestamp)) : null;
  const now = blockTime ?? Math.floor(Date.now() / 1000);
  const feeds = list.map((f, i): FeedRead => {
    const raw = r[i + 1];
    let roundId: string | null = null;
    let answer: string | null = null;
    let updatedAt: number | null = null;
    try {
      if (typeof raw === "string" && raw.length > 2) {
        const [rid, ans, , upd] = decodeFunctionResult({ abi: FEED_ABI, functionName: "latestRoundData", data: raw as `0x${string}` });
        if (ans > 0n && upd > 0n) {
          roundId = rid.toString();
          answer = ans.toString();
          updatedAt = Number(upd);
        }
      }
    } catch {
      // unreadable round: reported as null
    }
    const ageSec = updatedAt !== null ? Math.max(0, now - updatedAt) : null;
    return { id: f.id, label: f.label, kind: f.kind, feed: f.feed, description: f.description, decimals: f.decimals, roundId, answer, updatedAt, ageSec, stale: ageSec === null || ageSec > f.staleAfterSec, staleAfterSec: f.staleAfterSec };
  });
  return { block: head?.number ? Number(BigInt(head.number)) : null, blockTime, feeds, readAt: Date.now() };
}

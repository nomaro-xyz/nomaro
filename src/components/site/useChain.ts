"use client";

import { useJson } from "@/lib/useJson";

export type ChainFacts = { block: number | null; time: number | null; gasPriceWei: string | null; sealCode: boolean | null; readAt: number };
export type FeedRead = {
  id: string;
  label: string;
  kind: "crypto" | "stock";
  feed: string;
  description: string;
  decimals: number;
  roundId: string | null;
  answer: string | null;
  updatedAt: number | null;
  ageSec: number | null;
  stale: boolean;
  staleAfterSec: number;
};
export type FeedsSnapshot = { block: number | null; blockTime: number | null; feeds: FeedRead[]; readAt: number };

/** Head block, gas price and contract code from /api/chain, every 20 s while the tab is visible. */
export function useChain() {
  return useJson<ChainFacts>("/api/chain", 20_000);
}

/** Latest Chainlink rounds from /api/feeds (no parameters: nothing about a sketch is sent). */
export function useFeeds(every = 30_000) {
  return useJson<FeedsSnapshot>("/api/feeds", every);
}

export function gwei(wei: string | null | undefined): string {
  if (!wei) return "—";
  const g = Number(BigInt(wei)) / 1e9;
  return g < 0.01 ? g.toFixed(4) : g.toFixed(3);
}

/*
 * Chainlink price feeds on Robinhood Chain (chain 4663) that Nomaro reads as reference prices.
 * Checked on chain 30 Nov 2026 at block 126,254,624 (scripts in referensi/qa): description(), decimals() = 8 and a live
 * latestRoundData() for each proxy, round ids in phase 1. Stock feeds follow market hours: on weekends and holidays their last
 * round can be days old, and the site then labels the price "Sample price" (stale) instead of calling it live.
 * The token contract of each stock is listed for reference only; Nomaro never reads or moves tokens.
 */
export type Feed = {
  id: string;
  label: string;
  feed: `0x${string}`;
  description: string;
  decimals: number;
  kind: "crypto" | "stock";
  /** A round older than this is shown as stale ("Sample price"). Crypto feeds update at least hourly. */
  staleAfterSec: number;
};

export const FEEDS: Feed[] = [
  { id: "ETH", label: "Ether", feed: "0x78f3556b67e17df817d51ef5a990cdaf09e8d3a9", description: "ETH / USD", decimals: 8, kind: "crypto", staleAfterSec: 2 * 3600 },
  { id: "NVDA", label: "NVIDIA (stock token feed)", feed: "0x379ec4f7c378f34a1b47e4f3cbebcbac3e8e9f15", description: "RHNVDA / USD", decimals: 8, kind: "stock", staleAfterSec: 6 * 3600 },
  { id: "TSLA", label: "Tesla (stock token feed)", feed: "0x4a1166a659a55625345e9515b32adecea5547c38", description: "RHTSLA / USD", decimals: 8, kind: "stock", staleAfterSec: 6 * 3600 },
  { id: "AAPL", label: "Apple (stock token feed)", feed: "0x6b22a786baa607d76728168703a39ea9c99f2cd0", description: "Robinhood AAPL / USD", decimals: 8, kind: "stock", staleAfterSec: 6 * 3600 },
  { id: "SPY", label: "S&P 500 ETF (stock token feed)", feed: "0x319724394d3a0e3669269846abe664cd621f9f6a", description: "RHSPY / USD", decimals: 8, kind: "stock", staleAfterSec: 6 * 3600 },
  { id: "QQQ", label: "Nasdaq-100 ETF (stock token feed)", feed: "0x80901d846d5d7b030f26b480776ee3b29374c2ae", description: "Robinhood QQQ / USD", decimals: 8, kind: "stock", staleAfterSec: 6 * 3600 },
];

/** Used when no live round can be read: a round number, clearly labelled "Sample price" wherever it is shown. */
export const SAMPLE_PRICE_E8 = 2000_00000000n;

export const feedById = (id: string) => FEEDS.find((f) => f.id === id) ?? null;
export const feedByAddress = (a: string) => FEEDS.find((f) => f.feed.toLowerCase() === a.toLowerCase()) ?? null;

/** Multicall3 at its usual address (code confirmed on Robinhood Chain). */
export const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11";

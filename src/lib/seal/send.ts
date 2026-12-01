"use client";

/** Runs a wallet send; after 60 s without an answer, calls `slow` once (the wallet may not have broadcast the transaction). */
export async function withSlowNotice<T>(p: Promise<T>, slow: () => void, ms = 60_000): Promise<T> {
  const t = setTimeout(slow, ms);
  try {
    return await p;
  } finally {
    clearTimeout(t);
  }
}

export const SLOW_TEXT =
  "No answer from the wallet for 60 seconds. It may not have broadcast the transaction: check the wallet's activity list, and if nothing is pending, try again. On MetaMask, set the Robinhood Chain RPC to https://rpc.mainnet.chain.robinhood.com.";

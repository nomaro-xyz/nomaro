import { BRAND, CHAIN, TOKEN, explorerAddress, explorerLogs, hasGithub } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, sealLive } from "@/config/contracts";
import { allFeeds } from "@/lib/server/feeds";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { sealsView } from "@/lib/server/seals";
import { headBlock, rpcBatch } from "@/lib/server/chainread";
import { ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/*
 * GET /api/proof — what anyone can check about this deployment in one request: chain id answered by the RPC, latest block,
 * the contract with whether code is there, event counts from its own logs, the feeds read, the token, the commit and the source
 * repository. Linked from llms.txt and the footer.
 */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "proof", 20, 600))) return tooMany();
  let chainId: number | null = null;
  let latest: number | null = null;
  let code: boolean | null = null;
  try {
    latest = await headBlock();
    const r = await rpcBatch<string>([
      { method: "eth_chainId", params: [] },
      { method: "eth_getCode", params: [sealLive() ? CONTRACTS.seal : "0x0000000000000000000000000000000000000000", "latest"] },
    ]);
    chainId = typeof r[0] === "string" ? Number(BigInt(r[0])) : null;
    code = sealLive() ? typeof r[1] === "string" && r[1].length > 2 : null;
  } catch {
    // reported as null below
  }
  let events: Record<string, number> | null = null;
  let sealers: number | null = null;
  let scanned: unknown = null;
  try {
    const v = await sealsView();
    events = v.deployed ? v.counts : null;
    sealers = v.deployed ? v.sealers.length : null;
    scanned = v.scanned;
  } catch {
    // left null
  }
  return ok(
    {
      site: BRAND.url,
      chain: { name: CHAIN.name, expectedChainId: CHAIN.id, chainIdFromRpc: chainId, latestBlock: latest, explorer: CHAIN.explorer },
      contracts: {
        [CONTRACT_NAME]: sealLive()
          ? { address: CONTRACTS.seal, deployBlock: CONTRACTS.block, deployTx: CONTRACTS.tx || null, hasCode: code, explorer: explorerAddress(CONTRACTS.seal), events: explorerLogs(CONTRACTS.seal) }
          : { address: null, status: "not deployed yet" },
      },
      events,
      sealers,
      logScan: scanned,
      feeds: allFeeds().map((f) => ({ id: f.id, description: f.description, address: f.feed })),
      privacy: "Position sketches are computed in the browser. No route of this site accepts sketch inputs; the contract cross-check is an eth_call the browser sends to a public RPC only when the visitor clicks it.",
      token: { symbol: BRAND.symbol, address: TOKEN.isLive ? BRAND.ca : null, status: TOKEN.isLive ? "live" : "TBA" },
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.NEXT_PUBLIC_COMMIT ?? null,
      source: { repository: hasGithub ? BRAND.github : null },
      readAt: Date.now(),
    },
    10,
  );
}

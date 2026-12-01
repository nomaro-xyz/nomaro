import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { CONTRACTS, sealLive } from "@/config/contracts";
import { FEEDS } from "@/config/feeds";
import { VENUE } from "@/config/venue";

export const dynamic = "force-static";

export function GET() {
  const lines = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.slogan} ${BRAND.tagline}`,
    "",
    BRAND.description,
    "",
    "## What runs",
    `- /cockpit: trading interface for ${VENUE.longName} (${VENUE.api}): live perp markets, mark, index and funding; market and limit orders, leverage, reduce-only, cancel, close; positions, collateral and open orders read from the venue; pre-trade margin preview (PnL, share of margin, liquidation by the venue's rule), contract cross-check, request log.`,
    "- Orders are signed in the browser with an API key registered by the user's wallet (stored in the browser's IndexedDB) and posted straight to the venue. Nomaro holds no funds, deploys no perp contract and its server never sees keys, signatures or orders.",
    `- Funding the account: deposits and withdrawals happen on the venue's own app (${VENUE.app}).`,
    "- /seals: optional commit-reveal seals of trade plans on NomaroSketchSeal, settled at the first Chainlink round after a check time.",
    "- Not built (Concept): token features.",
    "",
    "## Proof",
    `- ${BRAND.url}/api/proof`,
    `- ${BRAND.url}/api/health`,
    `- ${BRAND.url}/api/feeds`,
    `- ${BRAND.url}/api/seals`,
    `- Contract NomaroSketchSeal: ${sealLive() ? `${CONTRACTS.seal} (${CHAIN.explorer}/address/${CONTRACTS.seal})` : "not deployed yet"}`,
    `- Chain: ${CHAIN.name}, chain id ${CHAIN.id}`,
    ...FEEDS.map((f) => `- Feed ${f.description}: ${f.feed}`),
    "",
    "## Links",
    `- Method: ${BRAND.url}/method`,
    `- Privacy: ${BRAND.url}/privacy`,
    ...(hasGithub ? [`- Source: ${BRAND.github}`] : []),
    ...(BRAND.hasX ? [`- X: ${BRAND.x}`] : []),
    `- Token: ${BRAND.symbol} (${BRAND.ca === "TBA" ? "contract address published at launch" : BRAND.ca})`,
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}

import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { CONTRACTS, sealLive } from "@/config/contracts";
import { FEEDS } from "@/config/feeds";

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
    "- /cockpit: margin simulator in the browser (long/short, entry, size, margin, fees, funding, maintenance rate, price slider, move table, shrink compare, contract cross-check, request log).",
    "- /seals: commit-reveal seals of sketches on NomaroSketchSeal, settled at the first Chainlink round after a check time.",
    "- Not built (Concept): real perpetual trading, token features.",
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

import { BRAND } from "@/config/brand";

export const FAQ: { q: string; a: string }[] = [
  { q: "What does Nomaro do today?", a: "It simulates a linear perpetual position in your browser: profit or loss at any price, its share of your initial margin, the margin left after the fees and funding you enter, and an approximate liquidation price. It also lets you seal a sketch on chain before a check time and reveal it later." },
  { q: "Is my position sent anywhere?", a: "No. The math runs in the page. The site's routes take no sketch parameters, saved sketches live in your browser's local storage, and the Requests tab of the simulator lists every request the page made. The only action that sends your numbers is the optional contract check, which goes from your browser to a public Robinhood Chain RPC when you press it." },
  { q: "Can I trade perpetuals here?", a: "No. Nomaro is a simulator in the works. No perpetual venue on Robinhood Chain is assumed, and real trading is a Concept, not a feature." },
  { q: "Where do the prices come from?", a: "From Chainlink price feeds on Robinhood Chain (ETH / USD and five stock-token feeds), read through this site's rate-limited relay with the round time shown. When a round is old, the price is labelled stale and treated as a sample, not as live." },
  { q: "How exact is the liquidation price?", a: "It is an estimate for a generic linear contract: equity meets your maintenance rate, counting the exit fee. Venues use their own mark price, tiers and engines, so their number can differ." },
  { q: "What is a seal for?", a: "To publish a stress test without picking it afterwards. You commit a hash of the sketch before a check time; after it, the contract settles the sketch at the first round of the feed you named. Seals you never reveal show up as lapsed next to your address." },
  { q: `Do I need ${BRAND.symbol}?`, a: `No. Everything works without it. ${BRAND.symbol} is a community token; its contract address is published at launch, and any token features are a Concept until built.` },
];

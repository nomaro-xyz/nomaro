import { isAddress } from "@/config/brand";
import type { Feed } from "@/config/feeds";

/*
 * Nomaro's own contract on Robinhood Chain (chain 4663).
 *   seal  NomaroSketchSeal (+ internal library NomaroMarginMath, inlined): commit-reveal seals of position sketches settled
 *         against the first Chainlink round after a check time, and the margin math as pure views. No funds, no admin.
 * NOT DEPLOYED YET: the owner deploys it from the local /deploy page, then pastes the address, block and tx here.
 * Everything in the cockpit works without it. Before deployment the "math matches the contract" check and the seal dry runs
 * run the compiled runtime code through an eth_call state override at a throwaway address (nothing is written anywhere).
 */
const DEPLOYED = {
  seal: "",
  /** Block of the deployment transaction (log scans start here). */
  block: 0,
  /** Creation transaction. */
  tx: "",
};

type Override = typeof DEPLOYED & { feeds?: Feed[] };

/**
 * Local tests only: NEXT_PUBLIC_NOMARO_TEST_CONTRACTS='{"seal":"0x…","block":1,"feeds":[…]}' at build time points a second
 * build at a contract (and an extra test feed) on an anvil chain. Never set it on Vercel.
 */
function testOverride(): Override | null {
  const raw = process.env.NEXT_PUBLIC_NOMARO_TEST_CONTRACTS;
  if (!raw) return null;
  try {
    const v = { ...DEPLOYED, ...(JSON.parse(raw) as Partial<Override>) };
    return isAddress(v.seal) ? v : null;
  } catch {
    return null;
  }
}

const OVERRIDE = testOverride();
export const CONTRACTS: typeof DEPLOYED = OVERRIDE ?? DEPLOYED;
/** Extra feeds a local test build adds (a test feed on anvil). Empty in production. */
export const TEST_FEEDS: Feed[] = OVERRIDE?.feeds ?? [];
export const sealLive = () => isAddress(CONTRACTS.seal);
export const CONTRACT_NAME = "NomaroSketchSeal" as const;
/** Throwaway address the runtime code is placed at for state-override calls before deployment. */
export const OVERRIDE_ADDRESS = "0x00000000000000000000000000000000004e4d52" as const;

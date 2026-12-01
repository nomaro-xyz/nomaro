import { isAddress } from "@/config/brand";
import type { Feed } from "@/config/feeds";

/*
 * Nomaro's own contract on Robinhood Chain (chain 4663).
 *   seal  NomaroSketchSeal (+ internal library NomaroMarginMath, inlined): commit-reveal seals of position sketches settled
 *         against the first Chainlink round after a check time, and the margin math as pure views. No funds, no admin.
 * Deployed on Robinhood Chain mainnet on 1 Dec 2026 (block 127,322,885); its runtime and creation code match this build byte
 * for byte (npm run verify-deployment). If DEPLOYED.seal is ever empty (a fork or a test build), the "math matches the
 * contract" check and the seal dry runs fall back to an eth_call state override at a throwaway address (nothing is written).
 */
const DEPLOYED = {
  seal: "0xa58b522394acb13796a5f486b6fbd0c95c76d560",
  /** Block of the deployment transaction (log scans start here). */
  block: 127322885,
  /** Creation transaction. */
  tx: "0xfa2f423d82c9805c5f6e097f112231a598cda45afeb230cf66de97a957dfbba2",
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

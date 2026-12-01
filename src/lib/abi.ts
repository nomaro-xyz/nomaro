import type { Abi } from "viem";
import ART from "@/lib/contracts/artifacts.json";

/** ABI of NomaroSketchSeal, straight from the forge build (scripts/contracts-artifacts.mjs). */
export const SEAL_ABI = ART.contracts.NomaroSketchSeal.abi as Abi;
/** Runtime code of this build, for eth_call state overrides before the contract is deployed. */
export const SEAL_RUNTIME = ART.contracts.NomaroSketchSeal.runtime as `0x${string}`;

/** The part of a Chainlink AggregatorV3 proxy the site reads. */
export const FEED_ABI = [
  { type: "function", name: "latestRoundData", stateMutability: "view", inputs: [], outputs: [{ name: "roundId", type: "uint80" }, { name: "answer", type: "int256" }, { name: "startedAt", type: "uint256" }, { name: "updatedAt", type: "uint256" }, { name: "answeredInRound", type: "uint80" }] },
  { type: "function", name: "getRoundData", stateMutability: "view", inputs: [{ name: "roundId", type: "uint80" }], outputs: [{ name: "roundId", type: "uint80" }, { name: "answer", type: "int256" }, { name: "startedAt", type: "uint256" }, { name: "updatedAt", type: "uint256" }, { name: "answeredInRound", type: "uint80" }] },
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
  { type: "function", name: "description", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
] as const;

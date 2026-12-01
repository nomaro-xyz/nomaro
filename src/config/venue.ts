/*
 * The perp venue Nomaro sends orders to: Lighter on Robinhood Chain, a separate exchange with its own API and signing
 * chain id (docs.lighter.xyz, "Lighter on Robinhood Chain"). Nomaro is an interface only: matching, margin, liquidation,
 * funds and region rules are the venue's. Every value here was checked on 1 Dec 2026 (referensi/trading/FEASIBILITY.txt).
 */

export const VENUE = {
  name: "Lighter",
  /** How the venue names this deployment. */
  longName: "Lighter on Robinhood Chain",
  api: "https://api.rh.lighter.xyz",
  ws: "wss://api.rh.lighter.xyz/stream",
  /** The venue's own app: deposits, withdrawals, key management. */
  app: "https://robinhoodchain.lighter.xyz",
  docs: "https://docs.lighter.xyz/developers/robinhood-chain/overview",
  /** Chain id used inside signed venue transactions (not the EVM chain id 4663). */
  signingChainId: 466324,
  /** The venue's contract on Robinhood Chain (deposits land here). */
  contract: "0x94bAB9693Ba2f6358507eFfcbd372b0660AFfF9d",
  collateral: "USDG",
} as const;

/** Official signer from github.com/elliottech/lighter-go v1.0.13 (Apache-2.0), served unchanged from /public/signer. */
export const SIGNER = {
  wasmUrl: "/signer/lighter-signer-v1.0.13.wasm",
  wasmSha256: "6caf0765a6f993bff0bd25ff4553ba8ea5657d0a6b85c767aae44ac5dcf17de9",
  runtimeUrl: "/signer/wasm_exec-go1.26.js",
  runtimeSha256: "0c949f4996f9a89698e4b5c586de32249c3b69b7baadb64d220073cc04acba14",
  version: 2,
} as const;

/** Transaction types (lighter-go types/txtypes/constants.go). */
export const TX = { changePubKey: 8, createOrder: 14, cancelOrder: 15, cancelAll: 16, updateLeverage: 20 } as const;
export const ORDER_TYPE = { limit: 0, market: 1 } as const;
export const TIF = { ioc: 0, gtt: 1, postOnly: 2 } as const;
export const MARGIN_MODE = { cross: 0, isolated: 1 } as const;

/** API key indexes the venue reserves for its own apps on Robinhood Chain: 0-3 and 157. */
export const RESERVED_KEY_INDEXES = new Set([0, 1, 2, 3, 157]);
/** Nomaro proposes this index first; if it is taken by another key the user picks another free one. */
export const DEFAULT_KEY_INDEX = 64;
export const isUsableKeyIndex = (i: number) => Number.isInteger(i) && i >= 4 && i <= 254 && !RESERVED_KEY_INDEXES.has(i);

/** Market orders: worst acceptable price = mark +/- this many basis points (user can change it). */
export const DEFAULT_SLIPPAGE_BPS = 50;
export const MAX_SLIPPAGE_BPS = 1000;

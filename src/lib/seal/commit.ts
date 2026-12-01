import { encodeAbiParameters, keccak256, toHex } from "viem";
import type { Sketch } from "@/lib/margin/math";

/*
 * The seal commitment, computed in the browser exactly as NomaroSketchSeal.commitmentOf():
 *   keccak256(abi.encode(COMMIT_TAG, chainid, contract, sealer, sketch, salt))
 * Only this hash goes on chain at seal time. The sketch and the salt stay in this browser (and in the file the trader saves)
 * until the trader decides to reveal.
 */
export const COMMIT_TAG = keccak256(toHex("NOMARO_SKETCH_SEAL_V1"));

export const SKETCH_TUPLE = {
  type: "tuple",
  components: [
    { name: "isLong", type: "bool" },
    { name: "entryPrice", type: "uint64" },
    { name: "notional", type: "uint64" },
    { name: "margin", type: "uint64" },
    { name: "maintPpm", type: "uint32" },
    { name: "feePpm", type: "uint32" },
    { name: "fundingPpm", type: "int32" },
  ],
} as const;

export const sketchArg = (s: Sketch) => ({
  isLong: s.isLong,
  entryPrice: s.entryPrice,
  notional: s.notional,
  margin: s.margin,
  maintPpm: Number(s.maintPpm),
  feePpm: Number(s.feePpm),
  fundingPpm: Number(s.fundingPpm),
});

export function commitmentOf(chainId: number, contract: `0x${string}`, sealer: `0x${string}`, s: Sketch, salt: `0x${string}`): `0x${string}` {
  return keccak256(
    encodeAbiParameters(
      [{ type: "bytes32" }, { type: "uint256" }, { type: "address" }, { type: "address" }, SKETCH_TUPLE, { type: "bytes32" }],
      [COMMIT_TAG, BigInt(chainId), contract, sealer, sketchArg(s), salt],
    ),
  );
}

/** 32 random bytes from the browser's CSPRNG. */
export function newSalt(): `0x${string}` {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return `0x${[...b].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/** What a trader keeps to reveal later. Saved in localStorage and offered as a file. */
export type SealSecret = {
  v: 1;
  contract: string;
  chainId: number;
  sealer: string;
  feed: string;
  checkAt: number;
  salt: `0x${string}`;
  commitment: `0x${string}`;
  sealId: number | null;
  tx: string | null;
  sketch: { isLong: boolean; entryPrice: string; notional: string; margin: string; maintPpm: string; feePpm: string; fundingPpm: string };
};

export const toSecretSketch = (s: Sketch): SealSecret["sketch"] => ({
  isLong: s.isLong,
  entryPrice: s.entryPrice.toString(),
  notional: s.notional.toString(),
  margin: s.margin.toString(),
  maintPpm: s.maintPpm.toString(),
  feePpm: s.feePpm.toString(),
  fundingPpm: s.fundingPpm.toString(),
});

export function fromSecretSketch(x: SealSecret["sketch"]): Sketch | null {
  try {
    return {
      isLong: Boolean(x.isLong),
      entryPrice: BigInt(x.entryPrice),
      notional: BigInt(x.notional),
      margin: BigInt(x.margin),
      maintPpm: BigInt(x.maintPpm),
      feePpm: BigInt(x.feePpm),
      fundingPpm: BigInt(x.fundingPpm),
    };
  } catch {
    return null;
  }
}

/** Parses a saved seal file; null when it is not one. */
export function parseSecret(text: string): SealSecret | null {
  try {
    const v = JSON.parse(text) as SealSecret;
    if (v?.v !== 1 || !/^0x[0-9a-fA-F]{64}$/.test(v.salt) || !/^0x[0-9a-fA-F]{64}$/.test(v.commitment) || !fromSecretSketch(v.sketch)) return null;
    return v;
  } catch {
    return null;
  }
}

"use client";

import { SIGNER, VENUE } from "@/config/venue";

/*
 * Browser side of the venue's official signer (lighter-go v1.0.13 web wasm, Apache-2.0, files in /public/signer).
 * Loaded only when the trader enables trading or signs something. Both files are checked against pinned sha256 values
 * before they run (the runtime through Subresource Integrity, the wasm by hashing the bytes). The private API key lives in
 * this tab's memory and in IndexedDB (keystore.ts); it is never sent anywhere. Only signed transactions leave the browser,
 * and they go straight to the venue.
 */

type Json = Record<string, unknown>;
type Fn = (...a: unknown[]) => unknown;
type Signed = { txHash: string; txInfo: string };

const RUNTIME_SRI = "sha256-DJSfSZb5qJaY5LXFht4yJJw7abe6rbZNIgBzzASsuhQ=";

let loading: Promise<void> | null = null;

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");

function loadRuntime(): Promise<void> {
  const g = globalThis as unknown as { Go?: unknown };
  if (g.Go) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SIGNER.runtimeUrl;
    s.integrity = RUNTIME_SRI;
    s.crossOrigin = "anonymous";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("The signer runtime failed to load or did not match its pinned hash."));
    document.head.appendChild(s);
  });
}

export function loadSigner(): Promise<void> {
  loading ??= (async () => {
    await loadRuntime();
    const res = await fetch(SIGNER.wasmUrl, { cache: "force-cache" });
    if (!res.ok) throw new Error(`The signer could not be downloaded (HTTP ${res.status}).`);
    const bytes = await res.arrayBuffer();
    const digest = hex(await crypto.subtle.digest("SHA-256", bytes));
    if (digest !== SIGNER.wasmSha256) throw new Error("The signer file does not match its pinned hash; nothing was signed.");
    const GoCtor = (globalThis as unknown as { Go: new () => { importObject: WebAssembly.Imports; run: (i: WebAssembly.Instance) => Promise<void> } }).Go;
    const go = new GoCtor();
    const { instance } = await WebAssembly.instantiate(bytes, go.importObject);
    void go.run(instance);
    for (let i = 0; i < 50 && (globalThis as unknown as Json)._signerVersion !== SIGNER.version; i++) await new Promise((r) => setTimeout(r, 20));
    if ((globalThis as unknown as Json)._signerVersion !== SIGNER.version) throw new Error("Unsupported signer version.");
  })().catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}

async function call<T = Json>(name: string, ...args: unknown[]): Promise<T> {
  await loadSigner();
  const f = (globalThis as unknown as Record<string, Fn>)[name];
  if (typeof f !== "function") throw new Error(`Signer function ${name} is missing.`);
  let r = await (f(...args) as Promise<unknown>);
  if (typeof r === "function") r = await (r as () => Promise<unknown>)();
  const o = r as Json;
  if (o && typeof o === "object" && typeof o.error === "string" && o.error) throw new Error(`Signer: ${o.error}`);
  return o as T;
}

const C = VENUE.signingChainId;

/** New random API key for (account, index). Returns the public key, the private key and the text the wallet must sign. */
export async function newKey(accountIndex: number, keyIndex: number, nonce: number) {
  const seed = hex(crypto.getRandomValues(new Uint8Array(64)).buffer);
  const r = await call<{ pk: string; prv: string; body: string }>("_createClient", seed, C, accountIndex, nonce, keyIndex, false);
  return { publicKey: r.pk, privateKey: r.prv, l1Message: r.body };
}

/** Loads a stored key into the signer. */
export async function useKey(privateKey: string, accountIndex: number, keyIndex: number) {
  const r = await call<{ pk: string }>("_createClientByPrv", privateKey, C, accountIndex, 0, keyIndex, false);
  await call("_selectClient", accountIndex, C, keyIndex);
  return r.pk;
}

export async function signChangePubKey(accountIndex: number, l1Signature: string, nonce: number, keyIndex: number): Promise<Signed> {
  await call("_selectClient", accountIndex, C, keyIndex);
  return call<Signed>("_signChangePubKey", accountIndex, l1Signature, nonce, keyIndex);
}

export type SignOrder = {
  accountIndex: number;
  keyIndex: number;
  marketId: number;
  clientOrderIndex: number;
  baseAmount: bigint;
  price: bigint;
  isAsk: 0 | 1;
  orderType: number;
  timeInForce: number;
  reduceOnly: boolean;
  /** -1 = 28 days (signer default) for resting orders, 0 for IOC/market */
  orderExpiry: number;
  nonce: number;
};

export async function signOrder(o: SignOrder): Promise<Signed> {
  await call("_selectClient", o.accountIndex, C, o.keyIndex);
  return call<Signed>(
    "_signCreateOrder",
    o.accountIndex,
    o.marketId,
    o.clientOrderIndex,
    o.baseAmount.toString(),
    o.price.toString(),
    o.isAsk,
    o.orderType,
    o.timeInForce,
    o.reduceOnly ? 1 : 0,
    "0",
    o.orderExpiry,
    o.nonce,
  );
}

export async function signCancel(accountIndex: number, keyIndex: number, marketId: number, orderIndex: string, nonce: number): Promise<Signed> {
  await call("_selectClient", accountIndex, C, keyIndex);
  return call<Signed>("_signCancelOrder", accountIndex, marketId, orderIndex, nonce);
}

export async function signLeverage(accountIndex: number, keyIndex: number, marketId: number, imf: number, marginMode: number, nonce: number): Promise<Signed> {
  await call("_selectClient", accountIndex, C, keyIndex);
  return call<Signed>("_signUpdateLeverage", accountIndex, marketId, imf, marginMode, nonce);
}

export async function authToken(accountIndex: number, keyIndex: number): Promise<{ token: string; deadline: number }> {
  await call("_selectClient", accountIndex, C, keyIndex);
  const r = await call<{ token: string; deadline: number }>("_createAuthToken", accountIndex, keyIndex);
  return { token: r.token, deadline: Number(r.deadline) };
}

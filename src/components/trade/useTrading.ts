"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useWallet } from "@/components/wallet/WalletProvider";
import { DEFAULT_KEY_INDEX, MARGIN_MODE, ORDER_TYPE, RESERVED_KEY_INDEXES, TIF, TX } from "@/config/venue";
import { pickKeyIndex, venue, VenueError, type VenueAccount, type VenueOrder, type VenuePosition } from "@/lib/venue/api";
import { keystore, type StoredKey } from "@/lib/venue/keystore";
import { closeOrderInput, imfForLeverage, scaleOrder, type MarketSpec, type OrderInput } from "@/lib/venue/scale";
import { declareNext } from "@/lib/netlog";

/*
 * Everything the cockpit needs from the venue, in one hook: live markets and funding (polled), the venue account of the
 * connected wallet, the locally stored API key, and the four write actions (enable trading, place, cancel, close).
 * Every write is signed in this browser and posted straight to the venue; Nomaro's server is never involved.
 */

export type KeyState = "none" | "checking" | "ready" | "replaced";
export type Activity = { at: number; kind: "ok" | "error" | "info"; text: string; txHash?: string };

const MARKETS_MS = 20_000;
const ACCOUNT_MS = 6_000;

export function useMarkets() {
  const [markets, setMarkets] = useState<MarketSpec[]>([]);
  const [funding, setFunding] = useState<Map<number, number>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState(0);
  useEffect(() => {
    let alive = true;
    let n = 0;
    const tick = async () => {
      try {
        const m = await venue.markets();
        if (!alive) return;
        setMarkets(m);
        setUpdatedAt(Date.now());
        setError(null);
        if (n++ % 3 === 0) setFunding(await venue.funding());
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      }
    };
    void tick();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void tick();
    }, MARKETS_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  return { markets, funding, error, updatedAt };
}

const errText = (e: unknown) => (e instanceof VenueError ? e.message : e instanceof Error ? e.message : String(e));

export function useTrading(markets: MarketSpec[]) {
  const { address, signMessage } = useWallet();
  const [accountIndex, setAccountIndex] = useState<number | null | undefined>(undefined);
  const [account, setAccount] = useState<VenueAccount | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [key, setKey] = useState<StoredKey | null>(null);
  const [keyState, setKeyState] = useState<KeyState>("none");
  const [orders, setOrders] = useState<VenueOrder[]>([]);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [log, setLog] = useState<Activity[]>([]);
  const auth = useRef<{ token: string; deadline: number } | null>(null);
  const nonce = useRef<number | null>(null);

  const note = useCallback((a: Omit<Activity, "at">) => setLog((l) => [{ ...a, at: Date.now() }, ...l].slice(0, 30)), []);

  // 1. Venue account for the connected wallet.
  useEffect(() => {
    setAccountIndex(undefined);
    setAccount(null);
    setKey(null);
    setKeyState("none");
    setOrders([]);
    auth.current = null;
    nonce.current = null;
    if (!address) return;
    let alive = true;
    venue
      .accountIndexFor(address)
      .then((i) => {
        if (alive) {
          setAccountIndex(i);
          setLookupError(null);
        }
      })
      .catch((e) => alive && setLookupError(errText(e)));
    return () => {
      alive = false;
    };
  }, [address]);

  // 2. Stored key for this wallet, checked against the key registered on the venue.
  const checkKey = useCallback(async () => {
    if (!address || accountIndex == null) return;
    const k = await keystore.get(address);
    if (!k || k.accountIndex !== accountIndex) {
      setKey(null);
      setKeyState("none");
      return;
    }
    setKeyState("checking");
    try {
      const keys = await venue.apiKeys(accountIndex);
      const onVenue = keys.find((x) => x.api_key_index === k.keyIndex)?.public_key ?? "";
      setKey(k);
      setKeyState(onVenue.toLowerCase() === k.publicKey.toLowerCase() ? "ready" : "replaced");
    } catch (e) {
      setKey(k);
      setKeyState("checking");
      setLookupError(errText(e));
    }
  }, [address, accountIndex]);
  useEffect(() => {
    void checkKey();
  }, [checkKey]);

  // 3. Account state (public endpoint), polled while the tab is visible.
  const refreshAccount = useCallback(async () => {
    if (accountIndex == null) return;
    try {
      setAccount(await venue.account(accountIndex));
      setLookupError(null);
    } catch (e) {
      setLookupError(errText(e));
    }
  }, [accountIndex]);
  useEffect(() => {
    if (accountIndex == null) return;
    void refreshAccount();
    const id = setInterval(() => document.visibilityState === "visible" && void refreshAccount(), ACCOUNT_MS);
    return () => clearInterval(id);
  }, [accountIndex, refreshAccount]);

  const signerModule = () => import("@/lib/venue/signer");

  const ensureSigner = useCallback(async () => {
    if (!key || keyState !== "ready") throw new Error("Enable trading first.");
    const s = await signerModule();
    await s.useKey(key.privateKey, key.accountIndex, key.keyIndex);
    return s;
  }, [key, keyState]);

  const takeNonce = useCallback(async () => {
    if (!key) throw new Error("No key.");
    if (nonce.current === null) nonce.current = await venue.nextNonce(key.accountIndex, key.keyIndex);
    return nonce.current++;
  }, [key]);

  // 4. Open orders need an auth token, made in this browser by the key (valid up to 8 h; we refresh after ~50 min).
  const refreshOrders = useCallback(
    async (marketIds: number[]) => {
      if (!key || keyState !== "ready" || marketIds.length === 0) {
        setOrders([]);
        return;
      }
      try {
        const s = await ensureSigner();
        if (!auth.current || auth.current.deadline * 1000 - Date.now() < 10 * 60_000) auth.current = await s.authToken(key.accountIndex, key.keyIndex);
        const all: VenueOrder[] = [];
        for (const m of marketIds) all.push(...(await venue.activeOrders(key.accountIndex, m, auth.current.token)));
        setOrders(all);
        setOrdersError(null);
      } catch (e) {
        setOrdersError(errText(e));
      }
    },
    [key, keyState, ensureSigner],
  );

  const send = useCallback(
    async (label: string, txType: number, signed: { txInfo: string; txHash: string }) => {
      declareNext(`${label}: signed in this browser, sent to the venue`);
      try {
        const r = await venue.sendTx(txType, signed.txInfo);
        note({ kind: "ok", text: `${label}: accepted by the venue`, txHash: r.txHash || signed.txHash });
        return r.txHash || signed.txHash;
      } catch (e) {
        nonce.current = null; // resync from the venue after any rejection
        throw e;
      }
    },
    [note],
  );

  const run = useCallback(
    async <T>(label: string, f: () => Promise<T>): Promise<T | null> => {
      setBusy(label);
      try {
        return await f();
      } catch (e) {
        note({ kind: "error", text: `${label}: ${errText(e)}` });
        return null;
      } finally {
        setBusy(null);
      }
    },
    [note],
  );

  /** Registers a fresh API key: the wallet signs the venue's own "Register Lighter Account" text. */
  const enableTrading = useCallback(
    (preferredIndex = DEFAULT_KEY_INDEX) =>
      run("Enable trading", async () => {
        if (!address || accountIndex == null) throw new Error("No venue account for this wallet.");
        const taken = (await venue.apiKeys(accountIndex)).map((k) => k.api_key_index);
        const keyIndex = pickKeyIndex(taken, preferredIndex, RESERVED_KEY_INDEXES);
        if (keyIndex === null) throw new Error("Every API key slot on this venue account is in use.");
        const s = await signerModule();
        const n = await venue.nextNonce(accountIndex, keyIndex).catch(() => 0);
        const k = await s.newKey(accountIndex, keyIndex, n);
        note({ kind: "info", text: `Key slot ${keyIndex}: asking the wallet to sign the venue's registration text` });
        const sig = await signMessage(k.l1Message);
        const signed = await s.signChangePubKey(accountIndex, sig, n, keyIndex);
        await send("Register API key", TX.changePubKey, signed);
        const stored: StoredKey = { address, accountIndex, keyIndex, publicKey: k.publicKey, privateKey: k.privateKey, createdAt: Date.now() };
        await keystore.put(stored);
        setKey(stored);
        // The venue applies the key after its own latency; wait until it is listed.
        for (let i = 0; i < 30; i++) {
          const keys = await venue.apiKeys(accountIndex);
          if (keys.find((x) => x.api_key_index === keyIndex)?.public_key?.toLowerCase() === k.publicKey.toLowerCase()) {
            setKeyState("ready");
            nonce.current = null;
            note({ kind: "ok", text: `Trading enabled with key slot ${keyIndex}` });
            return true;
          }
          await new Promise((r) => setTimeout(r, 2000));
        }
        setKeyState("replaced");
        throw new Error("The venue has not listed the new key yet. Reload in a minute.");
      }),
    [address, accountIndex, signMessage, send, note, run],
  );

  const forgetKey = useCallback(async () => {
    if (!address) return;
    await keystore.forget(address);
    setKey(null);
    setKeyState("none");
    setOrders([]);
    auth.current = null;
    note({ kind: "info", text: "Key removed from this browser. It stays registered on the venue until replaced there." });
  }, [address, note]);

  const placeOrder = useCallback(
    (market: MarketSpec, input: OrderInput, leverage: number | null) =>
      run(input.reduceOnly ? "Close" : "Place order", async () => {
        const scaled = scaleOrder(market, input);
        if (!scaled.ok) throw new Error(scaled.error);
        const s = await ensureSigner();
        const k = key!;
        if (leverage !== null && !input.reduceOnly) {
          const imf = imfForLeverage(leverage, market);
          const pos = account?.positions.find((p) => p.marketId === market.marketId);
          const current = pos ? Math.round(Number(pos.initialMarginFraction) * 100) : null;
          if (imf !== null && imf !== current) {
            const lv = await s.signLeverage(k.accountIndex, k.keyIndex, market.marketId, imf, pos?.marginMode ?? MARGIN_MODE.cross, await takeNonce());
            await send(`Leverage ${market.symbol} ${(10_000 / imf).toFixed(2)}x`, TX.updateLeverage, lv);
          }
        }
        const isMarket = input.kind === "market";
        const signed = await s.signOrder({
          accountIndex: k.accountIndex,
          keyIndex: k.keyIndex,
          marketId: market.marketId,
          clientOrderIndex: Date.now() % 2 ** 40,
          baseAmount: scaled.order.baseAmount,
          price: scaled.order.price,
          isAsk: scaled.order.isAsk,
          orderType: isMarket ? ORDER_TYPE.market : ORDER_TYPE.limit,
          timeInForce: isMarket ? TIF.ioc : input.postOnly ? TIF.postOnly : TIF.gtt,
          reduceOnly: !!input.reduceOnly,
          orderExpiry: isMarket ? 0 : -1,
          nonce: await takeNonce(),
        });
        const hash = await send(`${input.side === "buy" ? "Buy" : "Sell"} ${input.size} ${market.symbol} ${input.kind}${input.reduceOnly ? " reduce-only" : ""}`, TX.createOrder, signed);
        setTimeout(() => void refreshAccount(), 1200);
        return hash;
      }),
    [run, ensureSigner, key, account, takeNonce, send, refreshAccount],
  );

  const cancelOrder = useCallback(
    (o: VenueOrder) =>
      run("Cancel", async () => {
        const s = await ensureSigner();
        const signed = await s.signCancel(key!.accountIndex, key!.keyIndex, o.marketId, o.orderIndex, await takeNonce());
        const h = await send(`Cancel order ${o.orderIndex}`, TX.cancelOrder, signed);
        setOrders((x) => x.filter((y) => y.orderIndex !== o.orderIndex));
        return h;
      }),
    [run, ensureSigner, key, takeNonce, send],
  );

  const closePosition = useCallback(
    (p: VenuePosition, slippageBps: number) => {
      const m = markets.find((x) => x.marketId === p.marketId);
      if (!m) return Promise.resolve(null);
      return placeOrder(m, closeOrderInput(p, slippageBps), null);
    },
    [markets, placeOrder],
  );

  return {
    address,
    accountIndex,
    account,
    lookupError,
    key,
    keyState,
    orders,
    ordersError,
    busy,
    log,
    enableTrading,
    forgetKey,
    placeOrder,
    cancelOrder,
    closePosition,
    refreshOrders,
    refreshAccount,
  };
}

export type Trading = ReturnType<typeof useTrading>;

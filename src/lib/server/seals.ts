import "server-only";
import { decodeEventLog, toEventSelector, type AbiEvent } from "viem";
import { CONTRACTS, sealLive } from "@/config/contracts";
import { SEAL_ABI } from "@/lib/abi";
import { scanBack } from "@/lib/logscan";
import { headBlock, logReader, rpcBatch, type RawLog } from "@/lib/server/chainread";

/*
 * The public record of NomaroSketchSeal, rebuilt from its own events (whole history since the deploy block, gaps reported).
 * A seal shows only its commitment, feed and check time until it is revealed; a revealed one shows the sketch and the
 * settlement the contract computed. Lapsed = not revealed within 30 days of the check time (derived from the block time).
 */

const REVEAL_WINDOW = 30 * 86400;
const ev = (name: string) => SEAL_ABI.find((x) => x.type === "event" && x.name === name) as AbiEvent;
export const TOPIC_SEALED = toEventSelector(ev("Sealed"));
export const TOPIC_REVEALED = toEventSelector(ev("Revealed"));

export type SealView = {
  id: number;
  sealer: string;
  feed: string;
  commitment: string;
  checkAt: number;
  sealedRound: string;
  sealedBlock: number;
  sealedTx: string;
  status: "sealed" | "due" | "revealed" | "lapsed";
  reveal: null | {
    revealer: string;
    block: number;
    tx: string;
    sketch: { isLong: boolean; entryPrice: string; notional: string; margin: string; maintPpm: number; feePpm: number; fundingPpm: number };
    roundId: string;
    roundUpdatedAt: number;
    price: string;
    pnl: string;
    equity: string;
    pnlOfMarginPpm: string;
    liquidated: boolean;
  };
};

export type SealsView = {
  deployed: boolean;
  address: string | null;
  seals: SealView[];
  counts: { Sealed: number; Revealed: number };
  sealers: { address: string; sealed: number; revealed: number; lapsed: number; open: number }[];
  scanned: { fromBlock: number; toBlock: number; gaps: [number, number][]; stopped: boolean } | null;
  now: number;
  readAt: number;
};

let cache: { at: number; value: SealsView } | null = null;
let inflight: Promise<SealsView> | null = null;
const TTL = 15_000;

export async function sealsView(): Promise<SealsView> {
  if (cache && Date.now() - cache.at < TTL) return cache.value;
  inflight ??= build()
    .then((v) => {
      cache = { at: Date.now(), value: v };
      return v;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

async function build(): Promise<SealsView> {
  const empty = { seals: [], counts: { Sealed: 0, Revealed: 0 }, sealers: [], scanned: null, now: Math.floor(Date.now() / 1000), readAt: Date.now() };
  if (!sealLive()) return { deployed: false, address: null, ...empty };
  const head = await headBlock();
  const [blk] = await rpcBatch<{ timestamp?: string }>([{ method: "eth_getBlockByNumber", params: ["latest", false] }]).catch(() => [null]);
  const now = blk?.timestamp ? Number(BigInt(blk.timestamp)) : Math.floor(Date.now() / 1000);
  const read = logReader({ address: CONTRACTS.seal, topics: [[TOPIC_SEALED, TOPIC_REVEALED]] });
  const scan = await scanBack<RawLog>(read, Math.max(0, CONTRACTS.block), head, { maxCalls: 40 });
  const logs = [...scan.logs].sort((a, b) => Number(BigInt(a.blockNumber) - BigInt(b.blockNumber)) || Number(BigInt(a.logIndex) - BigInt(b.logIndex)));
  const byId = new Map<number, SealView>();
  const counts = { Sealed: 0, Revealed: 0 };
  for (const l of logs) {
    let d: { eventName: string; args: Record<string, unknown> };
    try {
      d = decodeEventLog({ abi: SEAL_ABI, topics: l.topics as [`0x${string}`], data: l.data as `0x${string}` }) as never;
    } catch {
      continue;
    }
    const a = d.args;
    if (d.eventName === "Sealed") {
      counts.Sealed++;
      byId.set(Number(a.id), {
        id: Number(a.id),
        sealer: String(a.sealer).toLowerCase(),
        feed: String(a.feed).toLowerCase(),
        commitment: String(a.commitment),
        checkAt: Number(a.checkAt),
        sealedRound: String(a.sealedRound),
        sealedBlock: Number(BigInt(l.blockNumber)),
        sealedTx: l.transactionHash,
        status: "sealed",
        reveal: null,
      });
    } else if (d.eventName === "Revealed") {
      counts.Revealed++;
      const s = byId.get(Number(a.id));
      const k = a.sketch as { isLong: boolean; entryPrice: bigint; notional: bigint; margin: bigint; maintPpm: number; feePpm: number; fundingPpm: number };
      if (s)
        s.reveal = {
          revealer: String(a.revealer).toLowerCase(),
          block: Number(BigInt(l.blockNumber)),
          tx: l.transactionHash,
          sketch: { isLong: k.isLong, entryPrice: k.entryPrice.toString(), notional: k.notional.toString(), margin: k.margin.toString(), maintPpm: Number(k.maintPpm), feePpm: Number(k.feePpm), fundingPpm: Number(k.fundingPpm) },
          roundId: String(a.roundId),
          roundUpdatedAt: Number(a.roundUpdatedAt),
          price: String(a.price),
          pnl: String(a.pnl),
          equity: String(a.equity),
          pnlOfMarginPpm: String(a.pnlOfMarginPpm),
          liquidated: Boolean(a.liquidated),
        };
    }
  }
  const seals = [...byId.values()].map((s) => ({ ...s, status: s.reveal ? "revealed" : now >= s.checkAt + REVEAL_WINDOW ? "lapsed" : now >= s.checkAt ? "due" : "sealed" }) as SealView).sort((a, b) => b.id - a.id);
  const per = new Map<string, { address: string; sealed: number; revealed: number; lapsed: number; open: number }>();
  for (const s of seals) {
    const p = per.get(s.sealer) ?? { address: s.sealer, sealed: 0, revealed: 0, lapsed: 0, open: 0 };
    p.sealed++;
    if (s.status === "revealed") p.revealed++;
    else if (s.status === "lapsed") p.lapsed++;
    else p.open++;
    per.set(s.sealer, p);
  }
  return {
    deployed: true,
    address: CONTRACTS.seal,
    seals,
    counts,
    sealers: [...per.values()].sort((a, b) => b.sealed - a.sealed),
    scanned: { fromBlock: scan.fromBlock, toBlock: scan.toBlock, gaps: scan.gaps, stopped: scan.stopped },
    now,
    readAt: Date.now(),
  };
}

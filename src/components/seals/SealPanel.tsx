"use client";

import { useEffect, useMemo, useState } from "react";
import { decodeEventLog, decodeFunctionResult, encodeFunctionData } from "viem";
import { CHAIN, explorerTx } from "@/config/brand";
import { FEEDS } from "@/config/feeds";
import { TEST_FEEDS, sealLive } from "@/config/contracts";
import { SEAL_ABI } from "@/lib/abi";
import { explain, waitForReceipt } from "@/lib/client";
import type { Sketch } from "@/lib/margin/math";
import { commitmentOf, newSalt, toSecretSketch, type SealSecret } from "@/lib/seal/commit";
import { sealAddress, sealCall } from "@/lib/seal/onchain";
import { reasonsOf } from "@/lib/seal/reasons";
import { downloadSecret, saveSecret } from "@/lib/seal/secrets";
import { SLOW_TEXT, withSlowNotice } from "@/lib/seal/send";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { DownloadIcon, SealIcon } from "@/components/site/Icons";

/** Address used for dry runs without a wallet (no key behind it; eth_call only). */
export const SAMPLE_SEALER = "0x0000000000000000000000000000000000000001" as const;

const LEADS = [
  { label: "in 2 hours", sec: 2 * 3600 },
  { label: "in 24 hours", sec: 86400 },
  { label: "in 7 days", sec: 7 * 86400 },
];

export function SealPanel({ sketch }: { sketch: Sketch }) {
  const { address, sendTransaction } = useWallet();
  const { open } = useWalletModal();
  const feeds = [...FEEDS, ...TEST_FEEDS];
  const [feedId, setFeedId] = useState(feeds[0].id);
  const [lead, setLead] = useState(LEADS[1].sec);
  const [salt, setSalt] = useState<`0x${string}` | null>(null);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [dryRaw, setDry] = useState<{ bits: bigint; id: bigint | null; endpoint: string; sig: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [doneRaw, setDone] = useState<(SealSecret & { sig: string }) | null>(null);
  const [slow, setSlow] = useState(false);

  // The salt comes from the browser's CSPRNG, which the server render does not have.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setSalt(newSalt()), []);

  const feed = feeds.find((f) => f.id === feedId) ?? feeds[0];
  // Rounded to the minute so the commitment and the dry run use the same check time.
  const checkAt = Math.ceil((now + lead) / 60) * 60;
  const sealer = (address ?? SAMPLE_SEALER) as `0x${string}`;
  const commitment = useMemo(() => (salt ? commitmentOf(CHAIN.id, sealAddress(), sealer, sketch, salt) : null), [salt, sealer, sketch]);
  // Results belong to the inputs they were computed for.
  const sig = `${commitment}|${feed.feed}|${checkAt}`;
  const dry = dryRaw?.sig === sig ? dryRaw : null;
  const done = doneRaw?.sig === sig ? doneRaw : null;
  const data = commitment ? encodeFunctionData({ abi: SEAL_ABI, functionName: "seal", args: [commitment, feed.feed, BigInt(checkAt)] }) : null;

  const dryRun = async () => {
    if (!commitment || !data) return;
    setBusy("dry");
    setErr(null);
    try {
      const c = await sealCall(encodeFunctionData({ abi: SEAL_ABI, functionName: "checkSeal", args: [commitment, feed.feed, BigInt(checkAt)] }), sealer);
      const bits = "data" in c ? (decodeFunctionResult({ abi: SEAL_ABI, functionName: "checkSeal", data: c.data }) as bigint) : -1n;
      let id: bigint | null = null;
      if (bits === 0n) {
        const s = await sealCall(data, sealer);
        if ("data" in s) id = decodeFunctionResult({ abi: SEAL_ABI, functionName: "seal", data: s.data }) as bigint;
      }
      setDry({ bits, id, endpoint: c.endpoint, sig });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const sealNow = async () => {
    if (!address || !commitment || !data || !salt) return;
    setErr(null);
    setSlow(false);
    const secret: SealSecret = { v: 1, contract: sealAddress(), chainId: CHAIN.id, sealer: address, feed: feed.feed, checkAt, salt, commitment, sealId: null, tx: null, sketch: toSecretSketch(sketch) };
    // Kept BEFORE the wallet opens: without the salt the seal could never be revealed.
    if (!saveSecret(secret)) {
      setErr("This browser refused local storage, so the seal file could not be kept here. Download it first, then seal.");
      downloadSecret(secret);
      return;
    }
    setBusy("send");
    try {
      const tx = await withSlowNotice(sendTransaction({ to: sealAddress(), data }), () => setSlow(true));
      setBusy("wait");
      const r = await waitForReceipt(tx);
      if (!r.ok) throw new Error("The seal transaction failed on chain.");
      let id: number | null = null;
      for (const l of r.logs) {
        try {
          const d = decodeEventLog({ abi: SEAL_ABI, topics: l.topics as [`0x${string}`], data: l.data as `0x${string}` }) as { eventName: string; args: { id?: bigint } };
          if (d.eventName === "Sealed" && d.args.id !== undefined) id = Number(d.args.id);
        } catch {
          // another contract's log
        }
      }
      const final = { ...secret, sealId: id, tx };
      saveSecret(final);
      setDone({ ...final, sig });
    } catch (e) {
      setErr(explain(e));
    } finally {
      setBusy(null);
      setSlow(false);
    }
  };

  return (
    <div style={{ display: "grid", gap: 14 }} data-testid="seal-panel">
      <p className="small">
        Seal this sketch before a check time so a stress test cannot be picked afterwards. Only a hash goes on chain now; the sketch stays in this browser (and in the file you keep)
        until you reveal it. After the check time, the contract settles it against the first {feed.description} round updated at or after that time.
      </p>
      <div className="grid2" style={{ gap: 12 }}>
        <div className="field">
          <label htmlFor="seal-feed">Settle against</label>
          <select id="seal-feed" className="input" value={feedId} onChange={(e) => setFeedId(e.target.value)} data-testid="seal-feed">
            {feeds.map((f) => (
              <option key={f.id} value={f.id}>
                {f.description}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <span className="lbl">Check time</span>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {LEADS.map((l) => (
              <button key={l.sec} type="button" className={`chip ${lead === l.sec ? "amber" : ""}`} onClick={() => { setLead(l.sec); setNow(Math.floor(Date.now() / 1000)); }}>
                {l.label}
              </button>
            ))}
          </div>
          <span className="tiny mono" data-testid="seal-checkat">
            {new Date(checkAt * 1000).toUTCString()}
          </span>
        </div>
      </div>
      <div className="card" style={{ padding: 14 }}>
        <div className="kv">
          <span>Goes on chain now</span>
          <span>commitment, feed, check time</span>
        </div>
        <div className="kv">
          <span>Commitment</span>
          <span data-testid="seal-commitment">{commitment ?? "…"}</span>
        </div>
        <div className="kv">
          <span>Sealer bound into the hash</span>
          <span>{address ? sealer : `${SAMPLE_SEALER} (sample, no wallet)`}</span>
        </div>
        <div className="kv">
          <span>Stays private until reveal</span>
          <span>side, entry, size, margin, rates, salt</span>
        </div>
        <details style={{ marginTop: 6 }}>
          <summary className="tiny" style={{ cursor: "pointer" }}>
            Exact call data of seal()
          </summary>
          <p className="mono tiny" style={{ wordBreak: "break-all", marginTop: 6 }} data-testid="seal-calldata">
            {data}
          </p>
        </details>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn" onClick={dryRun} disabled={!commitment || busy !== null} data-testid="seal-dry">
          {busy === "dry" ? "Running…" : "Dry run (free, no wallet)"}
        </button>
        {address ? (
          <button type="button" className="btn primary" onClick={sealNow} disabled={!sealLive() || busy !== null} data-testid="seal-send">
            <SealIcon size={14} /> {busy === "send" ? "Confirm in wallet…" : busy === "wait" ? "Waiting for the block…" : "Seal with wallet"}
          </button>
        ) : (
          <button type="button" className="btn primary" onClick={open} data-testid="seal-connect">
            Connect to seal
          </button>
        )}
        <button type="button" className="btn small" onClick={() => setSalt(newSalt())}>
          New salt
        </button>
      </div>
      {!sealLive() ? <p className="tiny">NomaroSketchSeal is not deployed yet: the dry run runs this build&apos;s compiled code at a throwaway address. Sealing with a wallet opens once the contract is live.</p> : null}
      {dry ? (
        <div className={`note ${dry.bits === 0n ? "good" : "bad"}`} data-testid="seal-dry-result">
          {dry.bits === 0n
            ? `Would pass: checkSeal() = 0 and seal() returns id ${dry.id ?? "?"} (from ${new URL(dry.endpoint).host}). Nothing was written.`
            : `Would be refused: ${reasonsOf(dry.bits).map((r) => r.text).join("; ") || "unknown reason"}.`}
          <div className="tiny" style={{ marginTop: 4 }}>
            The dry run sent only the commitment, the feed and the check time; the settled numbers appear only after a reveal.
          </div>
        </div>
      ) : null}
      {slow ? <p className="alert">{SLOW_TEXT}</p> : null}
      {err ? <p className="alert" data-testid="seal-error">{err}</p> : null}
      {done ? (
        <div className="note good" data-testid="seal-done">
          Sealed{done.sealId ? ` as #${done.sealId}` : ""}.{" "}
          <a href={explorerTx(done.tx ?? "")} target="_blank" rel="noreferrer" className="amber">
            Transaction
          </a>
          . The seal file is kept in this browser.{" "}
          <button type="button" className="btn small" onClick={() => downloadSecret(done)}>
            <DownloadIcon size={13} /> Download it too
          </button>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { decodeFunctionResult, encodeFunctionData } from "viem";
import { explorerTx } from "@/config/brand";
import { feedByAddress } from "@/config/feeds";
import { TEST_FEEDS, sealLive } from "@/config/contracts";
import { SEAL_ABI } from "@/lib/abi";
import { explain, waitForReceipt } from "@/lib/client";
import { outcomeAt } from "@/lib/margin/math";
import { pct, price as fmtPrice, usd, usdSigned } from "@/lib/margin/units";
import { fromSecretSketch, parseSecret, sketchArg, type SealSecret } from "@/lib/seal/commit";
import { firstRoundAfter, sealAddress, sealCall } from "@/lib/seal/onchain";
import { reasonsOf } from "@/lib/seal/reasons";
import { loadSecrets, saveSecret } from "@/lib/seal/secrets";
import { SLOW_TEXT, withSlowNotice } from "@/lib/seal/send";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { UploadIcon } from "@/components/site/Icons";

/* Reveal a seal from a seal file kept in this browser or uploaded. Revealing makes the sketch public on chain, by design. */

const feedName = (a: string) => feedByAddress(a)?.description ?? TEST_FEEDS.find((f) => f.feed.toLowerCase() === a.toLowerCase())?.description ?? a;

export function RevealPanel({ onRevealed }: { onRevealed: () => void }) {
  const [list, setList] = useState<SealSecret[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  // Local storage exists only in the browser: read after the first render.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setList(loadSecrets()), []);
  const upload = async (file: File) => {
    const s = parseSecret(await file.text());
    if (!s) return setMsg("That file is not a Nomaro seal file.");
    saveSecret(s);
    setList(loadSecrets());
    setMsg(null);
  };
  return (
    <div style={{ display: "grid", gap: 12 }} data-testid="reveal-panel">
      <p className="small">
        Seal files in this browser: {list.length}. Each one holds the sketch and the salt; without it a seal can never be revealed. Revealing publishes the sketch on chain.
      </p>
      <label className="btn small" style={{ width: "fit-content" }}>
        <UploadIcon size={13} /> Load a seal file
        <input type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} data-testid="reveal-upload" />
      </label>
      {msg ? <p className="alert">{msg}</p> : null}
      {list.map((s) => (
        <RevealRow key={s.commitment} secret={s} onRevealed={onRevealed} />
      ))}
    </div>
  );
}

function RevealRow({ secret, onRevealed }: { secret: SealSecret; onRevealed: () => void }) {
  const { address, sendTransaction } = useWallet();
  const { open } = useWalletModal();
  const [round, setRound] = useState<{ roundId: bigint; answer: bigint; updatedAt: bigint } | null | "none">(null);
  const [bits, setBits] = useState<bigint | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tx, setTx] = useState<string | null>(null);
  const [slow, setSlow] = useState(false);
  const sketch = fromSecretSketch(secret.sketch)!;
  const [now] = useState(() => Math.floor(Date.now() / 1000));
  const due = now >= secret.checkAt;
  const sameContract = secret.contract.toLowerCase() === sealAddress().toLowerCase();

  const find = async () => {
    setBusy("find");
    setErr(null);
    try {
      const r = await firstRoundAfter(secret.feed, secret.checkAt);
      setRound(r ?? "none");
      if (r && secret.sealId) {
        const c = await sealCall(encodeFunctionData({ abi: SEAL_ABI, functionName: "checkReveal", args: [BigInt(secret.sealId), sketchArg(sketch), secret.salt, r.roundId] }));
        if ("data" in c) setBits(decodeFunctionResult({ abi: SEAL_ABI, functionName: "checkReveal", data: c.data }) as bigint);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const reveal = async () => {
    if (!round || round === "none" || !secret.sealId) return;
    setBusy("send");
    setErr(null);
    setSlow(false);
    try {
      const data = encodeFunctionData({ abi: SEAL_ABI, functionName: "reveal", args: [BigInt(secret.sealId), sketchArg(sketch), secret.salt, round.roundId] });
      const h = await withSlowNotice(sendTransaction({ to: sealAddress(), data }), () => setSlow(true));
      setBusy("wait");
      const r = await waitForReceipt(h);
      if (!r.ok) throw new Error("The reveal transaction failed on chain.");
      setTx(h);
      onRevealed();
    } catch (e) {
      setErr(explain(e));
    } finally {
      setBusy(null);
      setSlow(false);
    }
  };

  const settled = round && round !== "none" ? outcomeAt(sketch, round.answer) : null;
  const calldata = round && round !== "none" && secret.sealId ? encodeFunctionData({ abi: SEAL_ABI, functionName: "reveal", args: [BigInt(secret.sealId), sketchArg(sketch), secret.salt, round.roundId] }) : null;
  return (
    <div className="card" style={{ padding: 14, display: "grid", gap: 8 }} data-testid="reveal-row">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <span className="h4">Seal {secret.sealId ? `#${secret.sealId}` : "(not confirmed)"}</span>
        <span className={`chip ${due ? "amber" : ""}`}>{due ? "check time passed" : `check time ${new Date(secret.checkAt * 1000).toUTCString()}`}</span>
      </div>
      <p className="small">
        {sketch.isLong ? "Long" : "Short"} {usd(sketch.notional, 0)} with {usd(sketch.margin, 0)} margin from {fmtPrice(sketch.entryPrice)} · settles on {feedName(secret.feed)}
      </p>
      {!sameContract ? <p className="tiny">This file belongs to a different contract address ({secret.contract}).</p> : null}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="btn small" disabled={busy !== null} onClick={find} data-testid="reveal-find">
          {busy === "find" ? "Searching rounds…" : "Find the settlement round"}
        </button>
        {address ? (
          <button type="button" className="btn small primary" disabled={!sealLive() || !round || round === "none" || bits !== 0n || busy !== null || !!tx} onClick={reveal} data-testid="reveal-send">
            {busy === "send" ? "Confirm in wallet…" : busy === "wait" ? "Waiting for the block…" : "Reveal with wallet"}
          </button>
        ) : (
          <button type="button" className="btn small primary" onClick={open}>
            Connect to reveal
          </button>
        )}
      </div>
      {round === "none" ? <p className="tiny">No round of this feed has reached the check time yet.</p> : null}
      {settled && round && round !== "none" ? (
        <div className="note" data-testid="reveal-preview">
          First round at or after the check time: …{round.roundId.toString().slice(-6)} at {fmtPrice(round.answer)} ({new Date(Number(round.updatedAt) * 1000).toUTCString()}). Settled in the
          browser: {usdSigned(settled.pnl)} ({pct(settled.pnlOfMarginPpm, 1, true)} of margin), margin left {usd(settled.equity)}
          {settled.liquidated ? ", liquidated at that price" : ""}. checkReveal(): {bits === null ? "not run (no seal id)" : bits === 0n ? "0, would pass" : reasonsOf(bits).map((r) => r.text).join("; ")}.
          {calldata ? <span className="mono tiny" style={{ display: "block", wordBreak: "break-all", marginTop: 6 }}>{calldata}</span> : null}
        </div>
      ) : null}
      {slow ? <p className="alert">{SLOW_TEXT}</p> : null}
      {err ? <p className="alert">{err}</p> : null}
      {tx ? (
        <p className="good" data-testid="reveal-done">
          Revealed.{" "}
          <a href={explorerTx(tx)} target="_blank" rel="noreferrer">
            Transaction
          </a>
        </p>
      ) : null}
    </div>
  );
}

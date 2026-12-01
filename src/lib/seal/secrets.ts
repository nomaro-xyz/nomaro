"use client";

import { storageKey } from "@/config/storage";
import { parseSecret, type SealSecret } from "@/lib/seal/commit";

/* Seal files kept in this browser (localStorage). Losing one means the seal can never be revealed: the page also offers a download. */

const KEY = storageKey("seals");

export function loadSecrets(): SealSecret[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown[];
    return Array.isArray(raw) ? raw.map((x) => parseSecret(JSON.stringify(x))).filter((x): x is SealSecret => x !== null) : [];
  } catch {
    return [];
  }
}

/** Adds or replaces (by commitment). Returns false when the browser refuses storage. */
export function saveSecret(s: SealSecret): boolean {
  try {
    const list = loadSecrets().filter((x) => x.commitment !== s.commitment);
    localStorage.setItem(KEY, JSON.stringify([s, ...list].slice(0, 50)));
    return true;
  } catch {
    return false;
  }
}

export function downloadSecret(s: SealSecret) {
  const blob = new Blob([JSON.stringify(s, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `nomaro-seal-${s.sealId ?? s.commitment.slice(2, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

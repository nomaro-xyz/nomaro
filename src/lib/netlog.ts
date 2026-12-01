"use client";

/*
 * "Network requests from this page": every fetch the page makes is recorded here (method, URL, body size) and checked for the
 * current sketch's numbers, both as typed decimals and as the 32-byte words they become in contract call data. Assets the page
 * loads (scripts, fonts, images) are listed from the browser's resource timing. Nothing is sent anywhere: the log lives in memory
 * and disappears with the tab.
 */

export type NetEntry = { id: number; at: number; method: string; url: string; bytes: number; kind: "fetch" | "asset"; carries: boolean; declared?: string };

type Probe = { decimals: string[]; words: string[] };

const entries: NetEntry[] = [];
const listeners = new Set<() => void>();
let probe: Probe = { decimals: [], words: [] };
let next = 1;
let installed = false;
let declaredNext: string | null = null;

let snap: NetEntry[] = [];
const emit = () => {
  snap = entries.slice();
  listeners.forEach((f) => f());
};

/** The values to look for: the trader's typed numbers and their fixed-point words. */
export function setProbe(decimals: string[], fixed: bigint[]) {
  probe = {
    decimals: decimals.map((d) => d.trim()).filter((d) => d.replace(/\D/g, "").length >= 4),
    words: fixed.filter((v) => v > 0n).map((v) => v.toString(16).padStart(64, "0")),
  };
}

export function carriesSketch(text: string): boolean {
  if (!text) return false;
  const low = text.toLowerCase();
  if (probe.words.some((w) => low.includes(w))) return true;
  return probe.decimals.some((d) => new RegExp(`(^|[^0-9.])${d.replace(/[.]/g, "\\.")}([^0-9]|$)`).test(text));
}

/** Marks the next fetch as one the visitor asked for (e.g. the contract check), so the log says why it carries the sketch. */
export function declareNext(reason: string) {
  declaredNext = reason;
}

export function install() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const orig = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const body = typeof init?.body === "string" ? init.body : "";
    const declared = declaredNext ?? undefined;
    declaredNext = null;
    entries.unshift({ id: next++, at: Date.now(), method: (init?.method ?? "GET").toUpperCase(), url, bytes: body.length, kind: "fetch", carries: carriesSketch(url) || carriesSketch(body), declared });
    if (entries.length > 200) entries.length = 200;
    emit();
    return orig(input as RequestInfo, init);
  };
  try {
    const seen = new Set<string>();
    const add = (list: PerformanceEntryList) => {
      for (const e of list as PerformanceResourceTiming[]) {
        if (e.initiatorType === "fetch" || seen.has(e.name)) continue;
        seen.add(e.name);
        entries.push({ id: next++, at: performance.timeOrigin + e.startTime, method: "GET", url: e.name, bytes: 0, kind: "asset", carries: carriesSketch(e.name) });
      }
      emit();
    };
    add(performance.getEntriesByType("resource"));
    new PerformanceObserver((l) => add(l.getEntries())).observe({ type: "resource", buffered: false });
  } catch {
    // resource timing unavailable: fetches are still logged
  }
}

/** Stable snapshot for useSyncExternalStore (a new array only after a change). */
export const netEntries = () => snap;
export function subscribe(f: () => void) {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
}

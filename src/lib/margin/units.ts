/*
 * Text <-> fixed point, without floating point on the way in. "1,000.5" USD -> 1000500000n micro-USD; "0.05" % -> 500n ppm.
 * Display helpers round for the eye only; every comparison uses the integers.
 */

/** Parses a decimal string into an integer with `decimals` places. Null when it is not a plain number. Extra places truncate. */
export function parseFixed(text: string, decimals: number): bigint | null {
  const t = text.trim().replace(/[,_\s$]/g, "");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const neg = t.startsWith("-");
  const [w, f = ""] = t.replace("-", "").split(".");
  const frac = (f + "0".repeat(decimals)).slice(0, decimals);
  const v = BigInt(w || "0") * 10n ** BigInt(decimals) + BigInt(frac || "0");
  return neg ? -v : v;
}

export const parseUsd = (t: string) => parseFixed(t, 6);
export const parsePrice = (t: string) => parseFixed(t, 8);
/** Percent text -> ppm ("0.5" % -> 5000). */
export const parsePctToPpm = (t: string) => parseFixed(t, 4);

/** Integer with `decimals` places -> exact decimal string, trailing zeros dropped. */
export function fixedToString(v: bigint, decimals: number): string {
  const neg = v < 0n;
  const a = neg ? -v : v;
  const s = a.toString().padStart(decimals + 1, "0");
  const w = s.slice(0, s.length - decimals);
  const f = s.slice(s.length - decimals).replace(/0+$/, "");
  return `${neg ? "-" : ""}${w}${f ? `.${f}` : ""}`;
}

const group = (w: string) => w.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** Rounds an integer with `decimals` places to `places` (half away from zero) and groups thousands. */
export function formatFixed(v: bigint, decimals: number, places: number): string {
  const neg = v < 0n;
  let a = neg ? -v : v;
  if (places < decimals) {
    const unit = 10n ** BigInt(decimals - places);
    a = (a + unit / 2n) / unit;
  } else a = a * 10n ** BigInt(places - decimals);
  const s = a.toString().padStart(places + 1, "0");
  const w = s.slice(0, s.length - places);
  const f = places ? `.${s.slice(s.length - places)}` : "";
  return `${neg && a !== 0n ? "-" : ""}${group(w)}${f}`;
}

/** micro-USD -> "$1,234.56" / "-$30.00". */
export function usd(v: bigint, places = 2): string {
  const s = formatFixed(v, 6, places);
  return s.startsWith("-") ? `-$${s.slice(1)}` : `$${s}`;
}

/** Signed micro-USD with an explicit plus. */
export const usdSigned = (v: bigint, places = 2) => (v > 0n ? `+${usd(v, places)}` : usd(v, places));

/** 8-decimal price -> "$2,000.00" (more places for small prices). */
export function price(v: bigint): string {
  const places = v >= 100n * 10n ** 8n ? 2 : v >= 10n ** 8n ? 4 : 6;
  return `$${formatFixed(v, 8, places)}`;
}

/** ppm -> "-30.00 %" with sign when asked. */
export function pct(ppm: bigint, places = 2, signed = false): string {
  const s = formatFixed(ppm, 4, places);
  return `${signed && ppm > 0n ? "+" : ""}${s} %`;
}

/** Number of seconds -> "3 min", "5 h", "2 d". */
export function ago(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "just now";
  if (seconds < 90) return `${Math.round(seconds)} s`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} min`;
  if (seconds < 172800) return `${Math.round(seconds / 3600)} h`;
  return `${Math.round(seconds / 86400)} d`;
}

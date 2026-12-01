import { priceAfterMove, validate, type Sketch } from "@/lib/margin/math";
import { fixedToString, parsePctToPpm, parsePrice, parseUsd } from "@/lib/margin/units";

/*
 * The cockpit form: what the trader types (strings) and the fixed-point sketch built from it. Defaults reproduce the order's
 * example: long, $1,000 position, $100 margin, fees and funding 0, slider at -3 %.
 */

export type SketchForm = {
  isLong: boolean;
  entry: string;
  notional: string;
  margin: string;
  maintPct: string;
  feePct: string;
  fundingPct: string;
};

export const EXAMPLE_FORM: SketchForm = { isLong: true, entry: "2000", notional: "1000", margin: "100", maintPct: "0.5", feePct: "0", fundingPct: "0" };
export const EXAMPLE_MOVE_BPS = -300;

export type Built = { sketch: Sketch | null; bits: bigint; errors: Partial<Record<keyof SketchForm, string>> };

export function buildSketch(f: SketchForm): Built {
  const errors: Built["errors"] = {};
  const entry = parsePrice(f.entry);
  const notional = parseUsd(f.notional);
  const margin = parseUsd(f.margin);
  const maint = parsePctToPpm(f.maintPct || "0");
  const fee = parsePctToPpm(f.feePct || "0");
  const funding = parsePctToPpm(f.fundingPct || "0");
  if (entry === null || entry <= 0n) errors.entry = "Enter a price above 0.";
  if (notional === null || notional <= 0n) errors.notional = "Enter a size above 0.";
  if (margin === null || margin <= 0n) errors.margin = "Enter a margin above 0.";
  if (maint === null) errors.maintPct = "Enter a number.";
  if (fee === null) errors.feePct = "Enter a number.";
  if (funding === null) errors.fundingPct = "Enter a number.";
  if (Object.keys(errors).length) return { sketch: null, bits: 0n, errors };
  const sketch: Sketch = { isLong: f.isLong, entryPrice: entry!, notional: notional!, margin: margin!, maintPpm: maint!, feePpm: fee!, fundingPpm: funding! };
  const bits = validate(sketch);
  return { sketch: bits === 0n ? sketch : null, bits, errors };
}

/** Same sketch with another position size (the "shrink" column). */
export const withNotional = (s: Sketch, notional: bigint): Sketch => ({ ...s, notional });

export const priceAt = (s: Sketch, moveBps: number) => priceAfterMove(s.entryPrice, BigInt(Math.round(moveBps)));

/** Sketch back to form strings (saved sketches, seal files). */
export function formOf(s: Sketch): SketchForm {
  return {
    isLong: s.isLong,
    entry: fixedToString(s.entryPrice, 8),
    notional: fixedToString(s.notional, 6),
    margin: fixedToString(s.margin, 6),
    maintPct: fixedToString(s.maintPpm, 4),
    feePct: fixedToString(s.feePpm, 4),
    fundingPct: fixedToString(s.fundingPpm, 4),
  };
}

/** Moves for the table, in basis points. */
export const MOVE_ROWS = [-1000, -500, -300, -100, 100, 300, 500, 1000];

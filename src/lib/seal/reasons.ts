/* Reason bits of NomaroSketchSeal.checkSeal / checkReveal (parity with the .sol is tested in reasons.test.ts). */
export const REASONS: { bit: bigint; name: string; text: string }[] = [
  { bit: 1n << 0n, name: "V_ENTRY", text: "Entry price is zero or out of range" },
  { bit: 1n << 1n, name: "V_NOTIONAL", text: "Position size is zero or out of range" },
  { bit: 1n << 2n, name: "V_MARGIN", text: "Margin is zero or out of range" },
  { bit: 1n << 3n, name: "V_MAINT", text: "Maintenance rate above 50 %" },
  { bit: 1n << 4n, name: "V_FEE", text: "Fee rate above 5 %" },
  { bit: 1n << 5n, name: "V_FUNDING", text: "Funding beyond plus or minus 100 %" },
  { bit: 1n << 8n, name: "R_FEED_NO_CODE", text: "The feed address has no code" },
  { bit: 1n << 9n, name: "R_FEED_UNREADABLE", text: "The feed cannot be read" },
  { bit: 1n << 10n, name: "R_FEED_NO_PRICE", text: "The feed has no price yet" },
  { bit: 1n << 11n, name: "R_CHECK_TOO_SOON", text: "Check time is less than 1 hour away" },
  { bit: 1n << 12n, name: "R_CHECK_TOO_FAR", text: "Check time is more than 365 days away" },
  { bit: 1n << 13n, name: "R_EMPTY_COMMITMENT", text: "Commitment is empty" },
  { bit: 1n << 14n, name: "R_UNKNOWN_SEAL", text: "No seal with this number" },
  { bit: 1n << 15n, name: "R_ALREADY_REVEALED", text: "This seal was already revealed" },
  { bit: 1n << 16n, name: "R_NOT_YET", text: "The check time has not come yet" },
  { bit: 1n << 17n, name: "R_LAPSED", text: "The 30-day reveal window has closed" },
  { bit: 1n << 18n, name: "R_WRONG_PREIMAGE", text: "Sketch and salt do not match the sealed hash" },
  { bit: 1n << 19n, name: "R_ROUND_UNREADABLE", text: "That feed round cannot be read" },
  { bit: 1n << 20n, name: "R_ROUND_TOO_EARLY", text: "That round was updated before the check time" },
  { bit: 1n << 21n, name: "R_ROUND_NOT_FIRST", text: "An earlier round is also after the check time" },
  { bit: 1n << 22n, name: "R_ROUND_PREV_UNREADABLE", text: "The round before it cannot be read" },
  { bit: 1n << 23n, name: "R_PRICE_RANGE", text: "Settlement price out of range" },
  { bit: 1n << 24n, name: "R_RESULT_RANGE", text: "The settled numbers do not fit the stored fields" },
];

export const reasonsOf = (bits: bigint) => REASONS.filter((r) => (bits & r.bit) !== 0n);

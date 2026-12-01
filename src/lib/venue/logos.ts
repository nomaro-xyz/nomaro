import LOGOS from "../../config/market-logos.json";

/*
 * Market logos. Every file under public/markets/ was downloaded and checked at build time by an internal tool (crypto
 * matched to the venue's mark price, stocks and funds to their exchange quote), so nothing is fetched from a third party
 * at runtime. A symbol the venue adds later and that has no file yet gets the neutral glyph, never a letter.
 * Logos are trademarks of their owners and are shown only to identify the market.
 */

const TABLE: Record<string, string> = LOGOS;

/** Venue symbol -> manifest key: spot pairs use their base ("AAPL/USDG" -> AAPL), delisted rows the live asset. */
export function logoKey(symbol: string): string {
  return symbol.split("/")[0].trim().replace(/_DELISTED$/i, "").toUpperCase();
}

/** Path of the committed logo for a venue symbol, or null when the generic glyph should be shown. */
export function marketLogo(symbol: string): string | null {
  return TABLE[logoKey(symbol)] ?? null;
}

/** Every symbol that has a logo (for tests and reports). */
export const LOGO_SYMBOLS = Object.keys(TABLE);

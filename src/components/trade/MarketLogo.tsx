"use client";

import { useState } from "react";
import { marketLogo } from "@/lib/venue/logos";

/** A market's logo (committed under /markets), or a neutral chart glyph when the venue lists something new. */
export function MarketLogo({ symbol, size = 22 }: { symbol: string; size?: number }) {
  const src = marketLogo(symbol);
  const [broken, setBroken] = useState(false);
  if (src && !broken) {
    // Plain <img>: next/image leaves tiny icons blank.
    return <img className="coin" src={src} width={size} height={size} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} style={{ width: size, height: size }} data-logo={symbol} />;
  }
  return (
    <span className="coin coin-generic" style={{ width: size, height: size }} aria-hidden="true" data-logo-generic={symbol}>
      <svg width={Math.round(size * 0.6)} height={Math.round(size * 0.6)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 4v16M17 4v16" />
        <rect x="4.5" y="8" width="5" height="7" rx="1" fill="currentColor" />
        <rect x="14.5" y="6" width="5" height="9" rx="1" />
      </svg>
    </span>
  );
}

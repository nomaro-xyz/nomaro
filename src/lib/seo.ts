import type { Metadata } from "next";
import { BRAND, CHAIN, hasGithub } from "@/config/brand";

/** Share image version: sha256 prefix of src/app/opengraph-image.jpg (bump when the file changes). */
export const OG_V = "d177e73e";
export const OG_ALT = `${BRAND.name}: ${BRAND.slogan} ${BRAND.tagline}`;

export const HOME_TITLE = `${BRAND.name} | Perp trading cockpit on Robinhood Chain`;
export const HOME_DESCRIPTION = `Sketch a long or short, drag the price and see the profit or loss, its share of your margin, what is left and the approximate liquidation price. Runs in your browser; reference prices from Chainlink on ${BRAND.chainName}.`;

/** Per-route metadata: unique title, description, canonical URL on the production domain, matching share cards. */
export function pageMeta({ path, title, description, noindex = false }: { path: string; title: string; description: string; noindex?: boolean }): Metadata {
  const url = `${BRAND.url}${path === "/" ? "" : path}`;
  const images = [{ url: `/opengraph-image.jpg?v=${OG_V}`, width: 1200, height: 630, alt: OG_ALT }];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: BRAND.name, title, description, locale: "en_US", images },
    twitter: { card: "summary_large_image", ...(BRAND.hasX ? { site: BRAND.xHandle, creator: BRAND.xHandle } : {}), title, description, images: [{ url: `/twitter-image.jpg?v=${OG_V}`, alt: OG_ALT }] },
    robots: noindex ? { index: false, follow: true } : undefined,
  };
}

export function faqLd(items: { q: string; a: string }[]) {
  return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })) };
}

export const siteLd = [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${BRAND.url}/#org`,
    name: BRAND.name,
    url: BRAND.url,
    logo: `${BRAND.url}/icon.png`,
    sameAs: [...(BRAND.hasX ? [BRAND.x] : []), ...(hasGithub ? [BRAND.github] : [])],
    description: BRAND.description,
  },
  { "@context": "https://schema.org", "@type": "WebSite", "@id": `${BRAND.url}/#site`, name: BRAND.name, url: BRAND.url, inLanguage: "en", publisher: { "@id": `${BRAND.url}/#org` } },
];

export const appLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: `${BRAND.name} cockpit`,
  url: `${BRAND.url}/cockpit`,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Any (web browser)",
  description: `Trading interface for perpetual futures on Lighter on ${CHAIN.name}, with a pre-trade margin preview. Orders are signed in the browser and sent to the venue.`,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

/** Serialise JSON-LD for a script tag; "<" is escaped so a value can never close the tag. */
export function ldJson(data: unknown) {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}

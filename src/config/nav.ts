import { BRAND } from "@/config/brand";

export const NAV = [
  { href: "/cockpit", label: "Simulator" },
  { href: "/seals", label: "Seals" },
  { href: "/method", label: "Method" },
  { href: "/privacy", label: "Privacy" },
  { href: "/token", label: BRAND.symbol },
] as const;

/** Every public route, for the sitemap. */
export const ROUTES = ["/", "/cockpit", "/seals", "/method", "/privacy", "/api-docs", "/token"] as const;

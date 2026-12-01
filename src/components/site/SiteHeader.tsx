"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BRAND } from "@/config/brand";
import { NAV } from "@/config/nav";
import { CaBox } from "@/components/site/CaCopy";
import { Mark } from "@/components/site/Mark";
import { CloseIcon, MenuIcon } from "@/components/site/Icons";
import { NavWallet } from "@/components/wallet/WalletButton";

export function SiteHeader() {
  const path = usePathname();
  // The menu belongs to the page it was opened on: a navigation closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = (f: (v: boolean) => boolean) => setOpenOn(f(open) ? path : null);
  const app = path.startsWith("/cockpit") || path.startsWith("/seals");
  return (
    <>
      {app ? null : (
        <Link href="/privacy" className="nm-bar" data-testid="topbar">
          <span>The simulator runs in your browser. Your position sketch is never sent to this site.</span>
          <span className="pill">See what leaves the page</span>
        </Link>
      )}
      <header className="nm-header" data-testid="site-header">
        <div className={app ? "pad" : "frame pad"}>
          <div className="row">
            <Link href="/" className="nm-logo" aria-label={`${BRAND.name} home`}>
              <Mark size={26} />
              <span>{BRAND.name}</span>
            </Link>
            <nav className="nm-nav" aria-label="Main">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} aria-current={path === n.href || path.startsWith(`${n.href}/`) ? "page" : undefined}>
                  {n.label}
                </Link>
              ))}
            </nav>
            <div className="nm-right">
              <CaBox compact testid="ca-header" />
              <NavWallet />
              {app ? null : (
                <Link href="/cockpit" className="btn dark small hide-sm" data-testid="launch">
                  Open simulator
                </Link>
              )}
              <button type="button" className="iconbtn nm-burger" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((v) => !v)} data-testid="burger">
                {open ? <CloseIcon size={16} /> : <MenuIcon size={16} />}
              </button>
            </div>
          </div>
          {open ? (
            <nav className="nm-drawer" aria-label="Mobile">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href}>
                  {n.label}
                </Link>
              ))}
              <Link href="/api-docs">API</Link>
              <div className="pt-3">
                <CaBox testid="ca-drawer" />
              </div>
            </nav>
          ) : null}
        </div>
      </header>
    </>
  );
}

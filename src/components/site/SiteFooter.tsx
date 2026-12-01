import Link from "next/link";
import { BRAND, CHAIN, explorerAddress, hasGithub } from "@/config/brand";
import { CONTRACTS, sealLive } from "@/config/contracts";
import { CaBox } from "@/components/site/CaCopy";
import { Mark } from "@/components/site/Mark";
import { GithubIcon, XIcon } from "@/components/site/Icons";

export function SiteFooter() {
  return (
    <footer className="footer" style={{ borderTop: "1px solid var(--line)", marginTop: 0 }} data-testid="footer">
      <div className="frame pad" style={{ paddingTop: 48, paddingBottom: 28 }}>
        <div className="grid4" style={{ gap: 28 }}>
          <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
            <Link href="/" className="nm-logo">
              <Mark size={24} /> {BRAND.name}
            </Link>
            <p className="small">{BRAND.slogan} {BRAND.tagline}</p>
            <CaBox testid="ca-footer" />
            <div style={{ display: "flex", gap: 8 }}>
              {BRAND.hasX ? (
                <a className="iconbtn" href={BRAND.x} target="_blank" rel="noreferrer" aria-label="X">
                  <XIcon size={14} />
                </a>
              ) : null}
              {hasGithub ? (
                <a className="iconbtn" href={BRAND.github} target="_blank" rel="noreferrer" aria-label="GitHub">
                  <GithubIcon size={15} />
                </a>
              ) : null}
            </div>
          </div>
          <div className="small" style={{ display: "grid", gap: 8, alignContent: "start" }}>
            <span className="tiny">Product</span>
            <Link href="/cockpit">Simulator</Link>
            <Link href="/seals">Seals</Link>
            <Link href="/token">{BRAND.symbol}</Link>
          </div>
          <div className="small" style={{ display: "grid", gap: 8, alignContent: "start" }}>
            <span className="tiny">Learn</span>
            <Link href="/method">Method</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/api-docs">API</Link>
            <a href="/llms.txt">llms.txt</a>
          </div>
          <div className="small" style={{ display: "grid", gap: 8, alignContent: "start" }}>
            <span className="tiny">Proof</span>
            <a href="/api/proof" data-testid="footer-proof">/api/proof</a>
            <a href="/api/health">/api/health</a>
            {sealLive() ? (
              <a href={explorerAddress(CONTRACTS.seal)} target="_blank" rel="noreferrer">
                NomaroSketchSeal on the explorer
              </a>
            ) : (
              <span className="faint">NomaroSketchSeal: not deployed yet</span>
            )}
            <span className="faint">{CHAIN.name} · chain id {CHAIN.id}</span>
          </div>
        </div>
        <p className="tiny" style={{ marginTop: 32 }}>
          Simulation only. Results at a hypothetical price are not future results, and real venues use their own mark price, fees, funding and liquidation rules. Not financial advice. {BRAND.symbol} is a community token; it is not needed to use the simulator.
        </p>
      </div>
      <div className="footer-glow" aria-hidden="true" />
    </footer>
  );
}

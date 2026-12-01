import { PageHead } from "@/components/site/PageHead";
import { CaBox } from "@/components/site/CaCopy";
import { pageMeta } from "@/lib/seo";
import { BRAND, LAUNCHPAD, TOKEN, buyUrl, chartUrl } from "@/config/brand";

/** sha256 prefix of public/brand/token.webp (the owner's NOMARO.jpg at 512). */
const TOKEN_LOGO_V = "dedaf1dc";

export const metadata = pageMeta({ path: "/token", title: `${BRAND.symbol} token | Nomaro`, description: `${BRAND.symbol} is the community token of ${BRAND.name} on ${BRAND.chainName}. The simulator never needs it.` });

export default function Token() {
  const chart = chartUrl(BRAND.ca);
  return (
    <>
      <PageHead label="Token" title={`${BRAND.symbol} on ${BRAND.chainName}`} lead={`${BRAND.symbol} is a community token. The simulator, the contract check and sealing work without it, and nothing on this site promises a value or a return.`} />
      <div className="frame pad" style={{ paddingBottom: 90, display: "grid", gap: 20, maxWidth: 880 }}>
        <div className="card" style={{ padding: 20, display: "grid", gap: 12 }} data-testid="token-card">
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <img src={`/brand/token.webp?v=${TOKEN_LOGO_V}`} alt={`${BRAND.symbol} token logo`} width={56} height={56} style={{ width: 56, height: 56, borderRadius: 12 }} data-testid="token-logo" />
            <div style={{ display: "grid", gap: 2 }}>
              <strong>{BRAND.tokenName}</strong>
              <span className="small">{BRAND.symbol}</span>
            </div>
          </div>
          <div className="kv">
            <span>Name</span>
            <span>{BRAND.tokenName}</span>
          </div>
          <div className="kv">
            <span>Ticker</span>
            <span>{BRAND.symbol}</span>
          </div>
          <div className="kv">
            <span>Network</span>
            <span>{BRAND.chainName} (gas in ETH)</span>
          </div>
          <div className="kv">
            <span>Status</span>
            <span>{TOKEN.isLive ? "Live" : "Not launched yet: address published at launch"}</span>
          </div>
          <CaBox testid="ca-token" />
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <a className="btn primary" href={buyUrl()} target="_blank" rel="noreferrer">
              {TOKEN.isLive ? `Open on ${LAUNCHPAD.name}` : "At launch"}
            </a>
            {chart ? (
              <a className="btn" href={chart} target="_blank" rel="noreferrer">
                Chart on DEXTools
              </a>
            ) : null}
          </div>
        </div>
        <div className="note">Only the address shown here is the {BRAND.symbol} contract. Anything else using the name is not ours, and the team never sends the first direct message.</div>
        <div className="card" style={{ padding: 20, display: "grid", gap: 8 }}>
          <h2 className="h4">
            Token features <span className="badge concept">Concept</span>
          </h2>
          <p className="small">Ideas only, none built: holder access to saved-sketch sync across devices (encrypted), or to alerts when a sealed check time arrives. Each would be labelled when it exists. Nothing here is advice.</p>
        </div>
      </div>
    </>
  );
}

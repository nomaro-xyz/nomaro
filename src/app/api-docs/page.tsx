import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({ path: "/api-docs", title: "API | Nomaro", description: "Public read endpoints of Nomaro: feeds, chain status, seals, proof and health. None of them accepts a position sketch." });

const ROUTES: [string, string][] = [
  ["GET /api/feeds", "Latest Chainlink rounds of the reference feeds: price, round id, updatedAt, age, stale flag, head block."],
  ["GET /api/chain", "Head block and time, gas price, whether NomaroSketchSeal has code."],
  ["GET /api/seals", "Every Sealed and Revealed event of NomaroSketchSeal, derived states (sealed, due, revealed, lapsed), per-sealer counts, scanned block range and gaps."],
  ["GET /api/proof", "Chain id from the RPC, latest block, contract address and code, event counts, feeds, token, commit, source repository."],
  ["GET /api/health", "Chain id and commit (short form of /api/proof)."],
  ["POST /api/rpc", "JSON-RPC relay for the site's own reads and gas estimates: allowlisted methods and targets, no state overrides, no sending, rate limited."],
];

export default function ApiDocs() {
  return (
    <>
      <PageHead label="API" title="Read endpoints" lead="All endpoints are public, rate limited per network and cached for about ten seconds. None takes sketch parameters." />
      <div className="frame pad" style={{ paddingBottom: 90 }}>
        <div className="card scrollx" style={{ padding: 8 }}>
          <table className="tbl">
            <tbody>
              {ROUTES.map(([r, d]) => (
                <tr key={r}>
                  <td>{r.startsWith("GET") ? <a href={r.slice(4)}>{r}</a> : r}</td>
                  <td style={{ whiteSpace: "normal", fontFamily: "var(--font-sans)" }}>{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small" style={{ marginTop: 14 }}>
          Also: <a href="/llms.txt">/llms.txt</a>. Verify a deployment with <span className="mono">npm run verify-deployment -- --seal &lt;address&gt; --seal-tx &lt;tx&gt;</span>.
        </p>
      </div>
    </>
  );
}

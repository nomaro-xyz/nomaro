import Link from "next/link";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";
import { CHAIN } from "@/config/brand";

export const metadata = pageMeta({ path: "/privacy", title: "What leaves the page | Nomaro", description: "Which requests Nomaro makes, what each carries, where your trading key lives, and what goes to the venue when you place an order." });

const ROWS: [string, string, string][] = [
  ["GET venue markets, funding (api.rh.lighter.xyz)", "Markets, mark and index prices, funding, from your browser to the venue", "Nothing. No parameters."],
  ["GET venue account (api.rh.lighter.xyz)", "Your venue account index, collateral, positions, registered key slots", "Your wallet address or account index (the venue's data is public by address)."],
  ["GET venue open orders (api.rh.lighter.xyz)", "Your open orders, with an auth token signed by your key in the browser", "Your account index and the token. Not the key."],
  ["POST venue sendTx (api.rh.lighter.xyz)", "Register a key, set leverage, place, cancel or close an order: only when you press the button", "The signed transaction (market, size, price, side, flags). Sent straight to the venue, never to this site."],
  ["GET /api/feeds", "Latest Chainlink rounds for the six reference feeds", "Nothing. No parameters."],
  ["GET /api/chain", "Head block, gas price, whether the seal contract has code", "Nothing. No parameters."],
  ["POST /api/rpc (wallet only)", "Gas estimate and balance before a seal or reveal", "The seal call carries only a hash, a feed and a time. A reveal publishes the sketch on chain by design."],
  ["Contract check (button)", "eth_call of previewMany() from your browser to a public RPC", `Your sketch and nine prices, sent to ${new URL(CHAIN.rpc).host} (or the public fallback), never to this site. Only when you press it.`],
  ["Seal dry run (button)", "eth_call of checkSeal() and seal() to a public RPC", "A hash, a feed and a time. Not the sketch."],
  ["Page assets", "Scripts, fonts, images of this site", "Nothing about you beyond a normal page load."],
];

export default function Privacy() {
  return (
    <>
      <PageHead label="Privacy" title="What leaves the page" lead="The preview runs in your browser and orders go from your browser to the venue. This page lists every kind of request the site makes and what each one carries. The cockpit's Requests tab shows the live list for your own session." />
      <div className="frame pad" style={{ paddingBottom: 90, display: "grid", gap: 24 }}>
        <div className="card scrollx rv" style={{ padding: 8 }}>
          <table className="tbl" data-testid="privacy-table">
            <thead>
              <tr>
                <th>Request</th>
                <th>What for</th>
                <th>What it carries about you</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r[0]}>
                  <td>{r[0]}</td>
                  <td style={{ whiteSpace: "normal", fontFamily: "var(--font-sans)" }}>{r[1]}</td>
                  <td style={{ whiteSpace: "normal", fontFamily: "var(--font-sans)" }}>{r[2]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid2 rv" style={{ gap: 16 }}>
          <div className="card" style={{ padding: 20, display: "grid", gap: 8 }}>
            <h2 className="h4">Kept on your device</h2>
            <p className="small">
              Your venue API key lives in this browser&apos;s IndexedDB (database &quot;nomaro-venue&quot;) and is never sent anywhere; Forget key in the cockpit deletes it here (it stays
              registered on the venue until replaced there). Saved plans and seal files live in local storage. Nothing syncs, nothing is put in the URL, and there is no analytics script.
            </p>
          </div>
          <div className="card" style={{ padding: 20, display: "grid", gap: 8 }}>
            <h2 className="h4">What others can still see</h2>
            <p className="small">The hosting provider sees normal request logs (IP address, time, path) for this site's routes. The venue sees your requests to it, your orders and your positions, as with any venue front end. A public RPC you call for the contract check sees that call. Anything you seal is public as a hash; anything you reveal is public in full.</p>
          </div>
        </div>
        <p className="small rv">
          The end-to-end test of this site checks that no request to this site ever carries a key or an order, and that orders only leave when you press the button.{" "}
          <Link href="/cockpit" className="good">Open the cockpit</Link> and see the Requests tab.
        </p>
      </div>
    </>
  );
}

import Link from "next/link";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";
import { CHAIN } from "@/config/brand";

export const metadata = pageMeta({ path: "/privacy", title: "What leaves the page | Nomaro", description: "Exactly which requests Nomaro's simulator makes, what they carry, and the one optional action that sends your numbers to a public RPC." });

const ROWS: [string, string, string][] = [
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
      <PageHead label="Privacy" title="What leaves the page" lead="The simulator does its math in your browser. This page lists every kind of request it makes and what each one carries. The simulator's Requests tab shows the live list for your own session." />
      <div className="frame pad" style={{ paddingBottom: 90, display: "grid", gap: 24 }}>
        <div className="card scrollx rv" style={{ padding: 8 }}>
          <table className="tbl" data-testid="privacy-table">
            <thead>
              <tr>
                <th>Request</th>
                <th>What for</th>
                <th>What it carries about your sketch</th>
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
            <p className="small">Saved sketches and seal files live in this browser&apos;s local storage. Nothing syncs. The sketch is never put in the URL, so it does not end up in history or referrers. There is no analytics script on this site.</p>
          </div>
          <div className="card" style={{ padding: 20, display: "grid", gap: 8 }}>
            <h2 className="h4">What others can still see</h2>
            <p className="small">The hosting provider sees normal request logs (IP address, time, path) for the routes above. A public RPC you call for the contract check sees that call. Anything you seal is public as a hash; anything you reveal is public in full.</p>
          </div>
        </div>
        <p className="small rv">
          The end-to-end test of this site loads the simulator, changes the sketch and asserts that no request carries its numbers until the contract check is pressed. <Link href="/cockpit" className="good">Open the simulator</Link> and see the Requests tab.
        </p>
      </div>
    </>
  );
}

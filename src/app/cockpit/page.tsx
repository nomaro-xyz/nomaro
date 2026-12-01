import { Cockpit } from "@/components/cockpit/Cockpit";
import { JsonLd } from "@/components/JsonLd";
import { appLd, pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/cockpit",
  title: "Trade perps on Lighter | Nomaro",
  description: "Trade perpetual futures on Lighter on Robinhood Chain with your own keys: live markets, a pre-trade margin preview, market and limit orders, positions and open orders from the venue.",
});

export default function CockpitPage() {
  return (
    <>
      <JsonLd data={appLd} />
      <h1 className="sr-only">Nomaro trading cockpit</h1>
      <Cockpit />
    </>
  );
}

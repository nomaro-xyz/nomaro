import { Cockpit } from "@/components/cockpit/Cockpit";
import { JsonLd } from "@/components/JsonLd";
import { appLd, pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/cockpit",
  title: "Margin simulator | Nomaro",
  description: "Sketch a long or short, drag the price, and read the profit or loss, the share of your margin, what is left and the approximate liquidation price. Computed in your browser.",
});

export default function CockpitPage() {
  return (
    <>
      <JsonLd data={appLd} />
      <h1 className="sr-only">Nomaro margin simulator</h1>
      <Cockpit />
    </>
  );
}

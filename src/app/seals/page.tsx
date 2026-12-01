import { SealsBoard } from "@/components/seals/SealsBoard";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/seals",
  title: "Sealed stress tests | Nomaro",
  description: "Every sketch sealed on NomaroSketchSeal: hashes before the check time, settled results after the reveal, and lapsed seals counted per sealer.",
});

export default function SealsPage() {
  return (
    <div style={{ padding: 8, background: "#0b0d11", minHeight: "70vh" }}>
      <div className="pad" style={{ padding: "18px 10px 14px" }}>
        <span className="pill-label">Seals</span>
        <h1 className="h3" style={{ marginTop: 10 }}>
          Sealed before, revealed after.
        </h1>
        <p className="small" style={{ maxWidth: 760, marginTop: 6 }}>
          A seal is a hash of a sketch committed before a check time. After that time its owner can reveal it once, and the contract settles it at the first Chainlink round of the named feed.
          Sizes stay hidden until a reveal.
        </p>
      </div>
      <SealsBoard />
    </div>
  );
}

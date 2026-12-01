import Link from "next/link";

export default function NotFound() {
  return (
    <div className="frame pad" style={{ padding: "120px 24px", textAlign: "center" }}>
      <span className="pill-label">404</span>
      <h1 className="h2" style={{ marginTop: 14 }}>
        Nothing at this address.
      </h1>
      <p className="lead" style={{ marginTop: 10 }}>
        <Link href="/cockpit" className="good">
          Open the simulator
        </Link>{" "}
        or go <Link href="/">home</Link>.
      </p>
    </div>
  );
}

export function PageHead({ label, title, lead }: { label: string; title: string; lead?: string }) {
  return (
    <header className="frame pad" style={{ paddingTop: 72, paddingBottom: 28 }}>
      <span className="pill-label">{label}</span>
      <h1 className="h2" style={{ marginTop: 14 }}>
        {title}
      </h1>
      {lead ? (
        <p className="lead" style={{ marginTop: 12, maxWidth: 760 }}>
          {lead}
        </p>
      ) : null}
    </header>
  );
}

interface CompareItem {
  x: string;
  label: string;
  title: string;
  sub: string;
  highlight?: boolean;
}

const ITEMS: CompareItem[] = [
  {
    x: '×',
    label: 'LINK-IN-BIO',
    title: "A list of links isn't a site.",
    sub: 'Linktree · Beacons · Bio.link',
  },
  {
    x: '×',
    label: 'GENERIC BUILDERS',
    title: 'Built for dentists, not artists.',
    sub: 'Squarespace · Wix',
  },
  {
    x: '×',
    label: 'CUSTOM SITES',
    title: 'Needs a developer. Every time.',
    sub: 'WordPress · Bespoke',
  },
  {
    x: '✓',
    label: 'MODULES.FM',
    title: 'A real site. Shaped for artists.',
    sub: 'You + a name + ten minutes',
    highlight: true,
  },
];

export function CompareBoard() {
  return (
    <div className="cards-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
      {ITEMS.map((it) => (
        <div
          key={it.label}
          className="module-card"
          {...(it.highlight ? { 'data-variant': 'red' } : {})}
          style={{ minHeight: 280 }}
        >
          <div
            style={{
              fontFamily: 'Helvetica Neue, sans-serif',
              fontWeight: 900,
              fontSize: 56,
              lineHeight: 0.85,
              letterSpacing: '-0.03em',
              opacity: it.highlight ? 1 : 0.45,
            }}
          >
            {it.x}
          </div>
          <span className="ltr">{it.label}</span>
          <h3 className="ttl" style={{ fontSize: 22, lineHeight: 1.05 }}>
            {it.title}
          </h3>
          <p className="dsc" style={{ marginTop: 'auto' }}>
            {it.sub}
          </p>
        </div>
      ))}
    </div>
  );
}

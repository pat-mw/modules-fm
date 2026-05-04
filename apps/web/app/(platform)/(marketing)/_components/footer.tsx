import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mfm-footer">
      <div className="footer-top">
        <div>
          <h2 className="footer-bigmark">
            modules<span className="dot">.</span>fm
          </h2>
          <p
            style={{
              color: 'hsl(var(--mfm-muted-foreground))',
              fontSize: 14,
              marginTop: 16,
              maxWidth: 320,
            }}
          >
            A real website for artists. Built on shadcn/ui primitives.
          </p>
        </div>
        <div>
          <h5>PRODUCT</h5>
          <ul>
            <li>
              <Link href="#sections">Sections</Link>
            </li>
            <li>
              <Link href="#builder">Builder</Link>
            </li>
            <li>
              <Link href="#roadmap">Roadmap</Link>
            </li>
            <li>
              <Link href="#faq">FAQ</Link>
            </li>
          </ul>
        </div>
        <div>
          <h5>ACCOUNT</h5>
          <ul>
            <li>
              <Link href="/signup">Sign up</Link>
            </li>
            <li>
              <Link href="/login">Sign in</Link>
            </li>
            <li>
              <Link href="#faq">FAQ</Link>
            </li>
          </ul>
        </div>
        <div>
          <h5>LEGAL</h5>
          <ul>
            <li>
              <Link href="/legal/terms">Terms</Link>
            </li>
            <li>
              <Link href="/legal/privacy">Privacy</Link>
            </li>
          </ul>
        </div>
        <div>
          <h5>STATUS</h5>
          <ul>
            <li>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    width: 8,
                    height: 8,
                    background: 'hsl(var(--mfm-accent))',
                  }}
                />
                ALL SYSTEMS LIVE
              </span>
            </li>
            <li style={{ color: 'hsl(var(--mfm-muted-foreground))' }}>v1.0 · BETA</li>
          </ul>
        </div>
      </div>
      <div className="footer-bot">
        <div>© 2026 MODULES.FM</div>
        <div style={{ textAlign: 'center' }}>
          FREE DURING BETA · NO CREDIT CARD · NO CATCH · BUILT WITH SHADCN/UI
        </div>
        <div>SET / 08 — END</div>
      </div>
    </footer>
  );
}

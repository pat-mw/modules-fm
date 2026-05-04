import Link from 'next/link';

import { redirectIfAuthed } from '@modules-fm/auth/server';
import { Button } from '@modules-fm/ui/components/button';

import { BrandMark } from './_components/brand-mark';
import { BuilderDemo } from './_components/builder-demo';
import { ClaimForm } from './_components/claim-form';
import { CompareBoard } from './_components/compare-board';
import { Faq } from './_components/faq';
import { Footer } from './_components/footer';
import { HeroComp } from './_components/hero-comp';
import { HeroCrowd } from './_components/hero-crowd';
import { MobileMenu } from './_components/mobile-menu';
import { Roadmap } from './_components/roadmap';
import { SectionsGrid } from './_components/sections-grid';
import { ThemeToggleButton } from './_components/skiper-toggle';
import { Ticker } from './_components/ticker';
import { TopStrip } from './_components/top-strip';

const NAV_ITEMS = [
  { id: 'sections', label: 'Sections' },
  { id: 'builder', label: 'Builder' },
  { id: 'fits', label: 'VS' },
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'faq', label: 'FAQ' },
];

/**
 * Marketing landing page. Authenticated visitors are bounced straight
 * to /dashboard — there's no point showing them sign-up CTAs. The
 * Bauhaus design lives in marketing.css; section components are split
 * into _components/ so server vs client boundaries stay legible.
 */
export default async function MarketingPage() {
  await redirectIfAuthed();

  return (
    <>
      <TopStrip />

      <nav className="nav">
        <div className="nav-inner">
          <div className="nav-brand">
            <BrandMark />
          </div>
          <div className="nav-links">
            {NAV_ITEMS.map((s) => (
              <a key={s.id} href={`#${s.id}`}>
                {s.label}
              </a>
            ))}
          </div>
          <div className="nav-actions">
            <div className="nav-actions-desktop">
              <ThemeToggleButton variant="circle" start="bottom-right" />
              <Button asChild variant="ghost">
                <Link href="/login">Login</Link>
              </Button>
              <Button asChild>
                <Link href="/signup">Get started →</Link>
              </Button>
            </div>
            <div className="nav-actions-mobile">
              <MobileMenu />
            </div>
          </div>
        </div>
      </nav>

      <HeroCrowd />

      <section className="hero" id="hero">
        <div className="hero-grid">
          <div className="hero-left">
            <div className="hero-meta">
              <div>
                <div>SET / 06 — SHADCN BUILD</div>
                <div style={{ marginTop: 8 }}>HOMEPAGE — A4 — 2026</div>
              </div>
              <div className="num">06</div>
            </div>
            <h1 className="hero-headline">
              BUILD
              <br />
              YOUR <span className="punch">SOUND.</span>
              <br />
              <em>YOUR</em> SITE.
            </h1>
            <div className="hero-bottom">
              <div style={{ maxWidth: 560 }}>
                <div
                  className="font-mono-sm"
                  style={{ color: 'hsl(var(--mfm-muted-foreground))', marginBottom: 12 }}
                >
                  CLAIM YOUR NAME ▸ FREE DURING BETA
                </div>
                <ClaimForm id="hero-claim" />
              </div>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  alignItems: 'flex-end',
                }}
              >
                <span
                  className="font-mono-sm"
                  style={{ color: 'hsl(var(--mfm-muted-foreground))' }}
                >
                  SEE A LIVE EXAMPLE
                </span>
                <a
                  href="#example"
                  style={{
                    fontFamily: 'Helvetica Neue, sans-serif',
                    fontWeight: 900,
                    fontSize: 18,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <span
                    style={{
                      width: 32,
                      height: 1.5,
                      background: 'hsl(var(--mfm-border))',
                      display: 'inline-block',
                    }}
                  />
                  NOVA.FM →
                </a>
              </div>
            </div>
            <div className="shad-chip-row">
              <span className="shad-chip">
                <span className="dot" />
                Built on shadcn/ui
              </span>
              <span className="shad-chip">Radix primitives</span>
              <span className="shad-chip">Tailwind tokens</span>
              <span className="shad-chip">Bauhaus theme</span>
            </div>
          </div>
          <HeroComp />
        </div>
      </section>

      <Ticker />

      <section className="section" id="sections">
        <div className="s-head">
          <div className="num">
            02<span className="slash"> /</span>
          </div>
          <h2 className="title">
            A links page
            <br />
            is just one block.
            <br />
            Stack the rest.
          </h2>
          <div className="label">
            EVERY MODULE IS A &lt;CARD/&gt;. STATUS IS A &lt;BADGE/&gt;. CTA IS A &lt;BUTTON/&gt;.
          </div>
        </div>
        <SectionsGrid />
      </section>

      <section className="section" data-tone="dark" id="builder">
        <div className="s-head">
          <div className="num">
            03<span className="slash"> /</span>
          </div>
          <h2 className="title">
            Drag a block.
            <br />
            Type a word.
            <br />
            Hit publish.
          </h2>
          <div className="label">
            REAL EDITOR. &lt;TABS/&gt; &lt;SLIDER/&gt; &lt;SWITCH/&gt; &lt;TOOLTIP/&gt;
            &lt;BUTTON/&gt;.
          </div>
        </div>
        <BuilderDemo />
      </section>

      <section className="section" data-tone="dark" id="fits">
        <div className="s-head">
          <div className="num">
            04<span className="slash"> /</span>
          </div>
          <h2 className="title">
            Bigger than a link page.
            <br />
            Lighter than a builder.
          </h2>
          <div className="label">THE SHAPE IN THE MIDDLE.</div>
        </div>
        <CompareBoard />
      </section>

      <section className="section" id="roadmap">
        <div className="s-head">
          <div className="num">
            05<span className="slash"> /</span>
          </div>
          <h2 className="title">
            More on
            <br />
            the way.
          </h2>
          <div className="label">
            EACH PIECE SHIPS INDEPENDENTLY. STATUS IS A &lt;BADGE/&gt;.
          </div>
        </div>
        <Roadmap />
      </section>

      <section className="section" id="faq">
        <div className="s-head">
          <div className="num">
            06<span className="slash"> /</span>
          </div>
          <h2 className="title">
            Questions,
            <br />
            answered.
          </h2>
          <div className="label">&lt;ACCORDION TYPE=&quot;SINGLE&quot;/&gt;</div>
        </div>
        <Faq />
      </section>

      <section className="section" data-tone="dark" id="final">
        <div className="s-head">
          <div className="num">
            07<span className="slash"> /</span>
          </div>
          <h2 className="title">
            Ready when
            <br />
            you are.
          </h2>
          <div className="label">FREE DURING BETA · NO CREDIT CARD · NO CATCH</div>
        </div>
        <div
          style={{
            margin: '0 clamp(20px, 3.2vw, 48px)',
            border: '2px solid hsl(var(--mfm-border))',
            display: 'grid',
            gridTemplateColumns: '7fr 5fr',
            minHeight: 460,
          }}
        >
          <div
            style={{
              padding: 'clamp(36px,5vw,80px)',
              display: 'flex',
              flexDirection: 'column',
              gap: 28,
              borderRight: '2px solid hsl(var(--mfm-border))',
            }}
          >
            <div
              className="font-mono-sm"
              style={{ color: 'hsl(var(--mfm-muted-foreground))' }}
            >
              SET / 07 — END
            </div>
            <h3
              style={{
                fontFamily: 'Helvetica Neue, sans-serif',
                fontWeight: 900,
                fontSize: 'clamp(56px, 8vw, 132px)',
                lineHeight: 0.85,
                letterSpacing: '-0.04em',
                textTransform: 'uppercase',
                margin: 0,
              }}
            >
              YOUR SITE
              <br />
              IS <span style={{ color: 'hsl(var(--mfm-primary))' }}>ONE NAME</span>
              <br />
              AWAY.
            </h3>
            <ClaimForm id="final-claim" />
            <div style={{ display: 'flex', gap: 12 }}>
              <Button asChild>
                <Link href="/signup">Claim your name</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/login">Sign in →</Link>
              </Button>
            </div>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gridTemplateRows: 'repeat(4, 1fr)',
            }}
          >
            {[
              { bg: 'hsl(var(--mfm-primary))' },
              { bg: 'transparent', dot: true },
              { bg: 'hsl(var(--mfm-yellow))' },
              { bg: 'hsl(var(--mfm-accent))' },
              { bg: 'hsl(var(--mfm-card))', label: 'fm' },
              { bg: 'hsl(var(--mfm-yellow))' },
              { bg: 'hsl(var(--mfm-accent))' },
              { bg: 'hsl(var(--mfm-primary))' },
            ].map((c, i) => (
              <div
                key={i}
                style={{
                  background: c.bg,
                  borderRight: i % 2 === 0 ? '1.5px solid hsl(var(--mfm-border))' : 'none',
                  borderBottom: i < 6 ? '1.5px solid hsl(var(--mfm-border))' : 'none',
                  position: 'relative',
                  backgroundImage: c.dot
                    ? 'radial-gradient(hsl(var(--mfm-border)) 1.5px, transparent 1.5px)'
                    : 'none',
                  backgroundSize: '14px 14px',
                }}
              >
                {c.label ? (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'grid',
                      placeItems: 'center',
                      fontFamily: 'Helvetica Neue, sans-serif',
                      fontWeight: 900,
                      fontSize: 56,
                      letterSpacing: '-0.04em',
                      color: 'hsl(var(--mfm-foreground))',
                    }}
                  >
                    {c.label}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </section>

      <Footer />
    </>
  );
}

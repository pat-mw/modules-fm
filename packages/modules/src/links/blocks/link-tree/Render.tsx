import type { BlockRenderProps } from '@modules-fm/module-kit';

import type { LinkTreeConfig } from './schema';

/**
 * Server-rendered link tree. No interactivity, no client JS — mirrors
 * hero's pattern so the builder canvas can preview it without a
 * `ClientRender` slot (slice E open question).
 *
 * ### Validity filtering
 *
 * The schema only enforces length caps on `label` and `url` (see
 * schema.ts for why) — a half-typed URL like `not-a-url` is legal on
 * disk. Render filters defensively:
 *
 * - Items with empty `label` or `url` are dropped entirely.
 * - Items whose `url` fails `URL` parsing render their label as plain
 *   text (no anchor) rather than producing a broken link.
 *
 * This way the Editor can store intermediate state during a debounced
 * save without producing broken public output.
 */
export function LinkTreeRender({
  config,
}: BlockRenderProps<LinkTreeConfig>) {
  const items = config.items.filter((i) => i.label.trim() && i.url.trim());

  return (
    <section
      className="mx-auto flex max-w-xl flex-col gap-3 px-6 py-12"
      data-module="links"
      data-block="link-tree"
    >
      {config.heading.trim() ? (
        <h2 className="mb-2 text-center text-2xl font-semibold tracking-tight">
          {config.heading}
        </h2>
      ) : null}

      {items.map((item) => {
        const resolved = resolveHref(item.url);
        if (resolved === null) {
          return (
            <span
              key={item.id}
              className="border-border text-muted-foreground block rounded-md border px-4 py-3 text-center"
            >
              {item.label}
            </span>
          );
        }
        const isInternal = resolved.kind === 'internal';
        return (
          <a
            key={item.id}
            href={resolved.href}
            target={isInternal ? undefined : '_blank'}
            rel={isInternal ? undefined : 'noopener noreferrer'}
            className="border-border hover:bg-muted block rounded-md border px-4 py-3 text-center font-medium transition-colors"
          >
            {item.label}
          </a>
        );
      })}
    </section>
  );
}

type ResolvedHref =
  | { kind: 'external'; href: string }
  | { kind: 'internal'; href: string };

/**
 * Classify an artist-entered URL:
 *
 * - `"/about"` (or any string starting with `/`) → same-tenant
 *   internal path. Renders as a same-tab anchor — no `target="_blank"`
 *   / `rel="noopener"` so navigation feels like moving inside the
 *   site, not leaving to an external destination.
 * - Anything `new URL(...)` parses → external absolute URL. Renders
 *   as a new-tab anchor.
 * - Anything else → `null`. Caller degrades to a plain-text row so
 *   half-typed URLs persisted mid-debounce don't produce broken
 *   anchors.
 */
function resolveHref(url: string): ResolvedHref | null {
  if (url.startsWith('/')) return { kind: 'internal', href: url };
  try {
    new URL(url);
    return { kind: 'external', href: url };
  } catch {
    return null;
  }
}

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
        const href = safeHref(item.url);
        if (href === null) {
          return (
            <span
              key={item.id}
              className="border-border text-muted-foreground block rounded-md border px-4 py-3 text-center"
            >
              {item.label}
            </span>
          );
        }
        return (
          <a
            key={item.id}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="border-border hover:bg-muted block rounded-md border px-4 py-3 text-center font-medium transition-colors"
          >
            {item.label}
          </a>
        );
      })}
    </section>
  );
}

/**
 * Returns the URL unchanged if it parses, or `null` if it doesn't.
 * Leaves the malformed-URL branch to the caller so the render can
 * degrade to a plain-text row instead of rendering a broken `<a>`.
 */
function safeHref(url: string): string | null {
  try {
    new URL(url);
    return url;
  } catch {
    return null;
  }
}

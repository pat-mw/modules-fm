import type { BlockRenderProps } from '@modules-fm/module-kit';

import type { HeroConfig } from './schema';

/**
 * Server-rendered hero. No interactivity, no client JS — the builder
 * renders this inside the `s/[host]` RSC tree.
 *
 * `align` maps to Tailwind's `text-*` + flex alignment utilities. We read
 * `tenant.name` off the resolved tenant only as a fallback when the artist
 * hasn't set a headline yet (defensive — `schema` requires `headline`, but
 * a v2 migration could in theory loosen it).
 */
export function HeroRender({ config, tenant }: BlockRenderProps<HeroConfig>) {
  const alignment =
    config.align === 'start'
      ? 'items-start text-left'
      : config.align === 'end'
        ? 'items-end text-right'
        : 'items-center text-center';

  return (
    <section
      className={`flex flex-col ${alignment} mx-auto max-w-3xl gap-4 px-6 py-20`}
      data-module="hero"
      data-block="hero"
    >
      <h1 className="text-4xl font-bold tracking-tight md:text-5xl">
        {config.headline || tenant.name}
      </h1>
      {config.subtitle ? (
        <p className="text-muted-foreground max-w-xl text-lg">
          {config.subtitle}
        </p>
      ) : null}
    </section>
  );
}

# The First Three Modules

These are the modules to build first. They exercise the full architectural range without getting distracted by business logic:

1. **`hero`** — the simplest possible block-only module. One block, tiny config. Proves the builder → render pipeline.
2. **`links`** — block-only with a richer editor (array config, add/remove/reorder). Proves the editor UX pattern.
3. **`shows`** — full-feature module. Blocks + dedicated routes + server procedures + DB tables + dashboard UI + per-tenant settings. Proves every seam except webhooks/cron (which come with later modules like `tickets`).

Don't build all three at once. `hero` first (end-to-end, takes half a day), then `links`, then `shows` (a few days).

---

## 1. `hero` — block-only (simplest)

One block. A headline image with title/subtitle/CTA. Centered by default.

### Shape

```
packages/modules/src/hero/
├── manifest.ts
├── blocks/
│   └── hero/
│       ├── schema.ts
│       ├── Render.tsx
│       └── Editor.tsx
└── index.ts
```

### Manifest

```ts
// packages/modules/src/hero/manifest.ts
export const manifest = {
  slug: 'hero',
  version: 1,
  name: 'Hero',
  description: 'A large headline with optional image and call-to-action.',
  category: 'content',
  iconUrl: '/module-icons/hero.svg',
  capabilities: {
    blocks: ['hero'],
  },
} as const;
```

### Block schema

```ts
// packages/modules/src/hero/blocks/hero/schema.ts
import { z } from 'zod';

export const heroConfig = z.object({
  title: z.string().min(1).max(200),
  subtitle: z.string().max(400).optional(),
  imageAssetId: z.string().uuid().optional(),
  ctaLabel: z.string().max(40).optional(),
  ctaHref: z.string().url().optional(),
  align: z.enum(['left', 'center', 'right']).default('center'),
});

export type HeroConfig = z.infer<typeof heroConfig>;

export const defaultHeroConfig: HeroConfig = {
  title: 'Welcome',
  align: 'center',
};
```

### Render (server component)

```tsx
// packages/modules/src/hero/blocks/hero/Render.tsx
import Image from 'next/image';
import type { HeroConfig } from './schema';
import type { TenantContext } from '@modules-fm/module-kit';

export function HeroRender({
  config,
  tenant,
}: {
  config: HeroConfig;
  tenant: TenantContext;
}) {
  const alignClass =
    config.align === 'left' ? 'text-left items-start'
    : config.align === 'right' ? 'text-right items-end'
    : 'text-center items-center';

  return (
    <section className={`flex flex-col gap-4 py-16 px-6 ${alignClass}`}>
      {config.imageAssetId && (
        <div className="w-full max-w-3xl">
          {/* resolve asset URL via helper from @modules-fm/storage or similar */}
          <Image src={`/api/assets/${config.imageAssetId}`} alt="" width={1200} height={600} />
        </div>
      )}
      <h1 className="text-5xl font-bold tracking-tight">{config.title}</h1>
      {config.subtitle && (
        <p className="max-w-2xl text-xl text-muted-foreground">{config.subtitle}</p>
      )}
      {config.ctaLabel && config.ctaHref && (
        <a
          href={config.ctaHref}
          className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          {config.ctaLabel}
        </a>
      )}
    </section>
  );
}
```

### Editor (client component — inside the page builder)

```tsx
// packages/modules/src/hero/blocks/hero/Editor.tsx
'use client';

import { Input, Textarea, Label, Select } from '@modules-fm/ui/components';
import { AssetPicker } from '@modules-fm/ui/components/blocks/asset-picker';
import type { HeroConfig } from './schema';

export function HeroEditor({
  config,
  onChange,
}: {
  config: HeroConfig;
  onChange: (next: HeroConfig) => void;
}) {
  const patch = (p: Partial<HeroConfig>) => onChange({ ...config, ...p });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Label htmlFor="title">Title</Label>
        <Input id="title" value={config.title} onChange={(e) => patch({ title: e.target.value })} />
      </div>
      <div>
        <Label htmlFor="subtitle">Subtitle</Label>
        <Textarea
          id="subtitle"
          value={config.subtitle ?? ''}
          onChange={(e) => patch({ subtitle: e.target.value || undefined })}
        />
      </div>
      <div>
        <Label>Image</Label>
        <AssetPicker
          assetId={config.imageAssetId}
          onChange={(id) => patch({ imageAssetId: id })}
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label htmlFor="ctaLabel">CTA label</Label>
          <Input
            id="ctaLabel"
            value={config.ctaLabel ?? ''}
            onChange={(e) => patch({ ctaLabel: e.target.value || undefined })}
          />
        </div>
        <div>
          <Label htmlFor="ctaHref">CTA link</Label>
          <Input
            id="ctaHref"
            value={config.ctaHref ?? ''}
            onChange={(e) => patch({ ctaHref: e.target.value || undefined })}
          />
        </div>
      </div>
      <div>
        <Label htmlFor="align">Alignment</Label>
        <Select
          id="align"
          value={config.align}
          onChange={(v) => patch({ align: v as HeroConfig['align'] })}
          options={[
            { value: 'left', label: 'Left' },
            { value: 'center', label: 'Center' },
            { value: 'right', label: 'Right' },
          ]}
        />
      </div>
    </div>
  );
}
```

### Module entry

```ts
// packages/modules/src/hero/index.ts
import { defineModule, defineBlock } from '@modules-fm/module-kit';
import { manifest } from './manifest';
import { heroConfig, defaultHeroConfig } from './blocks/hero/schema';
import { HeroRender } from './blocks/hero/Render';
import { HeroEditor } from './blocks/hero/Editor';

export default defineModule({
  manifest,
  blocks: {
    hero: defineBlock({
      slug: 'hero',
      name: 'Hero',
      schema: heroConfig,
      default: defaultHeroConfig,
      Render: HeroRender,
      Editor: HeroEditor,
    }),
  },
});
```

### What this demonstrates

- Block schema validation (Zod at both write-time and render-time)
- Render = server component, Editor = client component, both live in the module folder
- `defineModule` / `defineBlock` as inference helpers
- No DB, no server, no routes — the minimum viable module

---

## 2. `links` — block-only, richer editor

A Linktree-style block: an ordered list of `{ label, url }` links rendered as a vertical stack of buttons.

### Shape

```
packages/modules/src/links/
├── manifest.ts
├── blocks/
│   └── link-tree/
│       ├── schema.ts
│       ├── Render.tsx
│       └── Editor.tsx
└── index.ts
```

### Manifest

```ts
export const manifest = {
  slug: 'links',
  version: 1,
  name: 'Links',
  description: 'A vertical list of links — a simple Linktree.',
  category: 'content',
  iconUrl: '/module-icons/links.svg',
  capabilities: { blocks: ['link-tree'] },
} as const;
```

### Schema

```ts
// packages/modules/src/links/blocks/link-tree/schema.ts
import { z } from 'zod';

export const linkItem = z.object({
  id: z.string().uuid(),      // client-generated for stable drag-reorder keys
  label: z.string().min(1).max(80),
  url: z.string().url(),
});

export const linkTreeConfig = z.object({
  heading: z.string().max(80).optional(),
  items: z.array(linkItem).max(20).default([]),
});

export type LinkTreeConfig = z.infer<typeof linkTreeConfig>;
export type LinkItem = z.infer<typeof linkItem>;

export const defaultLinkTreeConfig: LinkTreeConfig = {
  items: [],
};
```

### Editor — the interesting bit

```tsx
'use client';

import { nanoid } from 'nanoid';
import { Button, Input, Label } from '@modules-fm/ui/components';
import { Trash2, Plus, GripVertical } from 'lucide-react';
import { DndContext, closestCenter } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable } from '@dnd-kit/sortable';
import type { LinkTreeConfig, LinkItem } from './schema';

export function LinkTreeEditor({
  config,
  onChange,
}: {
  config: LinkTreeConfig;
  onChange: (next: LinkTreeConfig) => void;
}) {
  const patch = (p: Partial<LinkTreeConfig>) => onChange({ ...config, ...p });

  const addLink = () =>
    patch({ items: [...config.items, { id: nanoid(), label: '', url: '' }] });

  const updateLink = (id: string, p: Partial<LinkItem>) =>
    patch({ items: config.items.map((i) => (i.id === id ? { ...i, ...p } : i)) });

  const removeLink = (id: string) =>
    patch({ items: config.items.filter((i) => i.id !== id) });

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (active.id !== over?.id) {
      const oldIdx = config.items.findIndex((i) => i.id === active.id);
      const newIdx = config.items.findIndex((i) => i.id === over.id);
      patch({ items: arrayMove(config.items, oldIdx, newIdx) });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Label htmlFor="heading">Heading (optional)</Label>
        <Input
          id="heading"
          value={config.heading ?? ''}
          onChange={(e) => patch({ heading: e.target.value || undefined })}
        />
      </div>

      <DndContext collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={config.items.map((i) => i.id)}>
          <div className="flex flex-col gap-2">
            {config.items.map((item) => (
              <LinkRow
                key={item.id}
                item={item}
                onUpdate={(p) => updateLink(item.id, p)}
                onRemove={() => removeLink(item.id)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <Button variant="outline" onClick={addLink} disabled={config.items.length >= 20}>
        <Plus className="h-4 w-4 mr-2" /> Add link
      </Button>
    </div>
  );
}

function LinkRow({ item, onUpdate, onRemove }) {
  const { attributes, listeners, setNodeRef, transform } = useSortable({ id: item.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined }}
      className="flex items-center gap-2 rounded-md border p-2"
    >
      <button {...attributes} {...listeners} className="cursor-grab">
        <GripVertical className="h-4 w-4 text-muted-foreground" />
      </button>
      <Input
        placeholder="Label"
        value={item.label}
        onChange={(e) => onUpdate({ label: e.target.value })}
        className="flex-1"
      />
      <Input
        placeholder="https://…"
        value={item.url}
        onChange={(e) => onUpdate({ url: e.target.value })}
        className="flex-1"
      />
      <Button variant="ghost" size="icon" onClick={onRemove}>
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}
```

### What this demonstrates on top of `hero`

- Array-shaped block config (with validation)
- Drag-to-reorder pattern (reusable across other blocks)
- Editor state is entirely local to the Editor component — the page builder calls `onChange` with the full config and saves via oRPC on a debounce or explicit save

---

## 3. `shows` — full-feature module

A module for posting upcoming live shows. Each show has its own dedicated page. No ticketing, no payments — just listings + detail pages. Link out to external ticket sellers via a `ticketUrl` field.

This module exercises:

- Two blocks (list + featured)
- A mount path (`/shows`)
- Two public routes (index + detail)
- A full oRPC router (artist CRUD + public read)
- A module-owned DB table
- Per-tenant settings (default timezone)
- A dashboard Manager UI (artist creates/edits shows)

### Shape

```
packages/modules/src/shows/
├── manifest.ts
├── schema.ts                      # Drizzle: m_shows_shows
├── settings.ts                    # Zod: tenant-level settings (timezone)
│
├── blocks/
│   ├── upcoming-shows/
│   │   ├── schema.ts              # block config (title, limit)
│   │   ├── Render.tsx
│   │   └── Editor.tsx
│   └── featured-show/
│       ├── schema.ts              # block config (which show by id)
│       ├── Render.tsx
│       └── Editor.tsx
│
├── routes/
│   ├── ShowsIndex.tsx             # /shows
│   ├── ShowPage.tsx               # /shows/[showSlug]
│   └── index.ts                   # barrel
│
├── server/
│   └── orpc.ts                    # shows router
│
├── dashboard/
│   ├── Settings.tsx               # timezone picker
│   └── Manager.tsx                # CRUD shows
│
└── index.ts
```

### Manifest

```ts
export const manifest = {
  slug: 'shows',
  version: 1,
  name: 'Shows',
  description: 'List upcoming live shows with individual pages for each event.',
  category: 'events',
  iconUrl: '/module-icons/shows.svg',
  capabilities: {
    blocks: ['upcoming-shows', 'featured-show'],
    routes: { mountPath: '/shows' },
    server: { orpc: true },
    schema: { prefix: 'm_shows_' },
    settings: true,
  },
} as const;
```

### Module-owned table

```ts
// packages/modules/src/shows/schema.ts
import {
  pgTable, uuid, text, timestamp, index, uniqueIndex,
} from 'drizzle-orm/pg-core';
import { tenants } from '@modules-fm/db/schema/core';

export const shows = pgTable('m_shows_shows', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').notNull().references(() => tenants.id, { onDelete: 'cascade' }),

  slug: text('slug').notNull(),               // URL-safe, unique per tenant
  title: text('title').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  venue: text('venue').notNull(),
  city: text('city').notNull(),
  country: text('country'),
  description: text('description'),           // markdown allowed
  ticketUrl: text('ticket_url'),              // external link (no on-platform ticketing yet)
  coverAssetId: uuid('cover_asset_id'),       // references assets table from core schema

  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({
  tenantSlugIdx: uniqueIndex('m_shows_shows_tenant_slug_idx').on(t.tenantId, t.slug),
  tenantStartsIdx: index('m_shows_shows_tenant_starts_idx').on(t.tenantId, t.startsAt),
}));

export type Show = typeof shows.$inferSelect;
export type NewShow = typeof shows.$inferInsert;
```

This file must be re-exported from `packages/db/src/schema/index.ts` so Drizzle migrations include it:

```ts
// packages/db/src/schema/index.ts
export * from './core';
export * from './modules';
// module-owned schemas:
export * from '@modules-fm/modules/shows/schema';
```

### Settings schema

```ts
// packages/modules/src/shows/settings.ts
import { z } from 'zod';

export const settingsSchema = z.object({
  timezone: z.string().default('UTC'),        // IANA timezone name
  showPastShows: z.boolean().default(false),
});

export type ShowsSettings = z.infer<typeof settingsSchema>;
```

### oRPC router — the full CRUD surface

```ts
// packages/modules/src/shows/server/orpc.ts
import { z } from 'zod';
import { and, eq, gte, desc, asc } from 'drizzle-orm';
import { router } from '@modules-fm/orpc';
import { moduleProcedure, publicTenantProcedure } from '@modules-fm/module-kit';
import { shows } from '../schema';
import { revalidateTag } from 'next/cache';

const createInput = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/).min(1).max(80),
  title: z.string().min(1).max(200),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().optional(),
  venue: z.string().min(1).max(200),
  city: z.string().min(1).max(100),
  country: z.string().max(100).optional(),
  description: z.string().max(10_000).optional(),
  ticketUrl: z.string().url().optional(),
  coverAssetId: z.string().uuid().optional(),
});

const updateInput = createInput.partial().extend({ id: z.string().uuid() });

export const showsRouter = router({
  // ── artist-facing (dashboard) ─────────────────────────────────────
  create: moduleProcedure('shows')
    .input(createInput)
    .handler(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .insert(shows)
        .values({ tenantId: ctx.tenant.id, ...input })
        .returning();
      revalidateTag(`tenant:${ctx.tenant.id}`);
      revalidateTag(`tenant:${ctx.tenant.id}:shows`);
      return row;
    }),

  update: moduleProcedure('shows')
    .input(updateInput)
    .handler(async ({ ctx, input }) => {
      const { id, ...patch } = input;
      const [row] = await ctx.db
        .update(shows)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(shows.id, id), eq(shows.tenantId, ctx.tenant.id)))  // tenant scope
        .returning();
      if (!row) throw new Error('Not found');
      revalidateTag(`tenant:${ctx.tenant.id}:shows`);
      revalidateTag(`tenant:${ctx.tenant.id}:shows:${row.id}`);
      return row;
    }),

  remove: moduleProcedure('shows')
    .input(z.object({ id: z.string().uuid() }))
    .handler(async ({ ctx, input }) => {
      await ctx.db
        .delete(shows)
        .where(and(eq(shows.id, input.id), eq(shows.tenantId, ctx.tenant.id)));
      revalidateTag(`tenant:${ctx.tenant.id}:shows`);
    }),

  list: moduleProcedure('shows')
    .input(z.object({ includePast: z.boolean().default(false) }))
    .handler(async ({ ctx, input }) => {
      const where = input.includePast
        ? eq(shows.tenantId, ctx.tenant.id)
        : and(eq(shows.tenantId, ctx.tenant.id), gte(shows.startsAt, new Date()));
      return ctx.db.select().from(shows).where(where).orderBy(asc(shows.startsAt));
    }),

  get: moduleProcedure('shows')
    .input(z.object({ id: z.string().uuid() }))
    .handler(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .select()
        .from(shows)
        .where(and(eq(shows.id, input.id), eq(shows.tenantId, ctx.tenant.id)))
        .limit(1);
      return row ?? null;
    }),

  // ── visitor-facing (public, scoped by host) ───────────────────────
  public: router({
    listUpcoming: publicTenantProcedure
      .input(z.object({ limit: z.number().int().min(1).max(50).default(10) }).optional())
      .handler(async ({ ctx, input }) => {
        const limit = input?.limit ?? 10;
        return ctx.db
          .select()
          .from(shows)
          .where(and(
            eq(shows.tenantId, ctx.tenant.id),
            gte(shows.startsAt, new Date()),
          ))
          .orderBy(asc(shows.startsAt))
          .limit(limit);
      }),

    getBySlug: publicTenantProcedure
      .input(z.object({ slug: z.string() }))
      .handler(async ({ ctx, input }) => {
        const [row] = await ctx.db
          .select()
          .from(shows)
          .where(and(eq(shows.tenantId, ctx.tenant.id), eq(shows.slug, input.slug)))
          .limit(1);
        return row ?? null;
      }),
  }),
});
```

### Public route renderers

```tsx
// packages/modules/src/shows/routes/ShowsIndex.tsx
import { notFound } from 'next/navigation';
import { resolveTenant } from '@modules-fm/tenant';
import { unstable_cache } from 'next/cache';
import { loadUpcomingShows } from '../server/queries';   // small helper over Drizzle
import { formatShowDate } from '@modules-fm/ui/lib/format';

export async function ShowsIndex({
  params,
}: {
  params: Promise<{ host: string }>;
}) {
  const { host } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const upcoming = await getCachedUpcoming(tenant.id);

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <h1 className="mb-8 text-4xl font-bold tracking-tight">Upcoming shows</h1>
      {upcoming.length === 0 ? (
        <p className="text-muted-foreground">No upcoming shows at the moment.</p>
      ) : (
        <ul className="flex flex-col gap-6">
          {upcoming.map((s) => (
            <li key={s.id} className="rounded-lg border p-6">
              <a href={`/shows/${s.slug}`} className="block">
                <time className="text-sm text-muted-foreground">
                  {formatShowDate(s.startsAt)}
                </time>
                <h2 className="mt-1 text-2xl font-semibold">{s.title}</h2>
                <p className="text-muted-foreground">
                  {s.venue} · {s.city}{s.country ? `, ${s.country}` : ''}
                </p>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const getCachedUpcoming = (tenantId: string) =>
  unstable_cache(
    () => loadUpcomingShows(tenantId),
    ['shows:upcoming', tenantId],
    { tags: [`tenant:${tenantId}:shows`], revalidate: 300 },
  )();
```

```tsx
// packages/modules/src/shows/routes/ShowPage.tsx
import { notFound } from 'next/navigation';
import { resolveTenant } from '@modules-fm/tenant';
import { loadShowBySlug } from '../server/queries';
import { formatShowDate } from '@modules-fm/ui/lib/format';

export async function ShowPage({
  params,
}: {
  params: Promise<{ host: string; showSlug: string }>;
}) {
  const { host, showSlug } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) notFound();

  const show = await loadShowBySlug(tenant.id, showSlug);
  if (!show) notFound();

  return (
    <article className="mx-auto max-w-3xl px-6 py-12">
      <time className="text-sm text-muted-foreground">{formatShowDate(show.startsAt)}</time>
      <h1 className="mt-2 text-5xl font-bold tracking-tight">{show.title}</h1>
      <p className="mt-4 text-xl text-muted-foreground">
        {show.venue} · {show.city}{show.country ? `, ${show.country}` : ''}
      </p>
      {show.description && (
        <div className="prose mt-8">{/* render markdown */}{show.description}</div>
      )}
      {show.ticketUrl && (
        <a
          href={show.ticketUrl}
          className="mt-8 inline-flex rounded-md bg-primary px-6 py-3 text-base font-medium text-primary-foreground"
          target="_blank"
          rel="noreferrer"
        >
          Get tickets
        </a>
      )}
    </article>
  );
}
```

```ts
// packages/modules/src/shows/routes/index.ts
export { ShowsIndex } from './ShowsIndex';
export { ShowPage } from './ShowPage';
```

### Next.js route files (in `apps/web`)

These are one-liner re-exports that satisfy the App Router:

```tsx
// apps/web/app/s/[host]/(modules)/shows/layout.tsx
import { notFound } from 'next/navigation';
import { resolveTenant } from '@modules-fm/tenant';

export default async function ShowsLayout({ params, children }) {
  const { host } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant?.enabledModules.includes('shows')) notFound();
  return <>{children}</>;
}
```

```tsx
// apps/web/app/s/[host]/(modules)/shows/page.tsx
export { ShowsIndex as default } from '@modules-fm/modules/shows/routes';
```

```tsx
// apps/web/app/s/[host]/(modules)/shows/[showSlug]/page.tsx
export { ShowPage as default } from '@modules-fm/modules/shows/routes';
```

### Dashboard Manager (artist CRUD UI)

```tsx
// packages/modules/src/shows/dashboard/Manager.tsx
'use client';

import { useState } from 'react';
import { orpc } from '@modules-fm/orpc/client/react';
import { Button, Dialog, Input, Textarea, Label } from '@modules-fm/ui/components';
import { Plus } from 'lucide-react';

export function ShowsManager() {
  const [open, setOpen] = useState(false);
  const list = orpc.modules.shows.list.useQuery({ includePast: true });
  const create = orpc.modules.shows.create.useMutation({
    onSuccess: () => {
      list.refetch();
      setOpen(false);
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold">Shows</h2>
        <Button onClick={() => setOpen(true)}>
          <Plus className="mr-2 h-4 w-4" /> New show
        </Button>
      </div>

      {list.data && list.data.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {list.data.map((s) => (
            <li key={s.id} className="flex items-center justify-between rounded-md border p-4">
              <div>
                <div className="font-medium">{s.title}</div>
                <div className="text-sm text-muted-foreground">
                  {new Date(s.startsAt).toLocaleString()} · {s.venue}, {s.city}
                </div>
              </div>
              {/* edit / delete buttons */}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No shows yet.</p>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <ShowForm
          onSubmit={(values) => create.mutate(values)}
          submitting={create.isPending}
        />
      </Dialog>
    </div>
  );
}

function ShowForm({ onSubmit, submitting }) {
  // plain form with the createInput fields (slug, title, startsAt, venue, city, …)
  // on submit → call onSubmit(values)
  return null; /* flesh out */
}
```

### Entry

```ts
// packages/modules/src/shows/index.ts
import { defineModule, defineBlock } from '@modules-fm/module-kit';
import { manifest } from './manifest';
import { settingsSchema } from './settings';
import { showsRouter } from './server/orpc';

import { upcomingShowsConfig, defaultUpcomingShowsConfig } from './blocks/upcoming-shows/schema';
import { UpcomingShowsRender } from './blocks/upcoming-shows/Render';
import { UpcomingShowsEditor } from './blocks/upcoming-shows/Editor';
import { featuredShowConfig, defaultFeaturedShowConfig } from './blocks/featured-show/schema';
import { FeaturedShowRender } from './blocks/featured-show/Render';
import { FeaturedShowEditor } from './blocks/featured-show/Editor';

import { ShowsManager } from './dashboard/Manager';
import { ShowsSettings } from './dashboard/Settings';

export default defineModule({
  manifest,
  blocks: {
    'upcoming-shows': defineBlock({
      slug: 'upcoming-shows',
      name: 'Upcoming shows',
      schema: upcomingShowsConfig,
      default: defaultUpcomingShowsConfig,
      Render: UpcomingShowsRender,
      Editor: UpcomingShowsEditor,
    }),
    'featured-show': defineBlock({
      slug: 'featured-show',
      name: 'Featured show',
      schema: featuredShowConfig,
      default: defaultFeaturedShowConfig,
      Render: FeaturedShowRender,
      Editor: FeaturedShowEditor,
    }),
  },
  orpcRouter: showsRouter,
  settingsSchema,
  dashboard: {
    Manager: ShowsManager,
    Settings: ShowsSettings,
  },
});
```

### Blocks — briefly

The **`upcoming-shows`** block config is just `{ heading?: string; limit: number }`. Its Render fetches via a server call to `showsRouter.public.listUpcoming` (or directly from Drizzle with the same scoping) and renders a compact list.

The **`featured-show`** block config is `{ showId: string }`. Its Editor offers a dropdown populated from the artist's own shows (via `orpc.modules.shows.list.useQuery`). Its Render fetches the one show and lays it out hero-style.

Both are worth building because they show two patterns:

- **List block** (`upcoming-shows`) — fetches data at render time, driven by simple config (heading, limit)
- **Pointer block** (`featured-show`) — config references a specific record ID; the editor lets the artist pick which one, the renderer resolves it

Future modules like `photo-gallery`, `track-player`, or `tickets` will reuse these two patterns heavily.

### Registering the module

```ts
// packages/modules/src/registry.ts
import hero from './hero';
import links from './links';
import shows from './shows';

export const MODULE_REGISTRY = { hero, links, shows } satisfies Record<string, ModuleExport>;
```

```ts
// packages/modules/src/routers.ts
import shows from './shows';

export const moduleRouters = {
  shows: shows.orpcRouter,
  // hero and links have no server surface
};
```

### What this module demonstrates end-to-end

| Surface                           | Exercised by                                                 |
|-----------------------------------|--------------------------------------------------------------|
| Multiple blocks per module        | `upcoming-shows` + `featured-show`                           |
| Dedicated routes                  | `/shows`, `/shows/[showSlug]`                                |
| Route guard via layout            | `ShowsLayout` checks `enabledModules.includes('shows')`      |
| Module-owned table                | `m_shows_shows` with FK + index + cascade                    |
| oRPC artist procedures            | `create`, `update`, `remove`, `list`, `get`                  |
| oRPC public procedures            | `public.listUpcoming`, `public.getBySlug` (host-scoped)      |
| Tenant scoping at every layer     | Every DB call filters by `ctx.tenant.id`                     |
| Per-tenant settings               | `settingsSchema` (timezone, showPastShows)                    |
| Dashboard UIs contributed by module | `Manager.tsx`, `Settings.tsx` rendered in `/dashboard/modules/shows` |
| Cache invalidation                | `revalidateTag('tenant:{id}:shows')` on mutations            |
| Client ↔ server type safety       | oRPC react hooks in Manager, same router used in RSC queries |

---

## After These Three

Once `hero`, `links`, and `shows` are working, the next modules write themselves:

- **`bio`** — block-only, rich text + photo (like `hero` but markdown-backed)
- **`photo-gallery`** — block-only with multi-asset picker (reuses the asset picker from Hero's editor)
- **`music-player`** — block-only with Spotify/Bandcamp embed support
- **`tickets`** — like `shows` but adds checkout, Stripe Connect, QR codes, webhook handling. This is the first module to exercise the webhook and email surfaces. Build it after Stripe integration is scoped separately.

Each new module is a folder under `packages/modules/src/` following the same shape. The architecture pays dividends here: every new module lights up without touching any other part of the codebase.

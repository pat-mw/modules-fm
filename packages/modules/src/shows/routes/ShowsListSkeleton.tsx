/**
 * Loading skeleton for the `/shows` index page.
 *
 * Server-renderable (no `'use client'`). Matches the visual
 * structure of `ShowsIndex.tsx`'s rendered list (heading + a few
 * placeholder rows) so the layout doesn't shift when the real
 * data resolves.
 */
export function ShowsListSkeleton() {
  return (
    <section
      data-module="shows"
      data-skeleton="shows-index"
      className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-12"
    >
      <div
        aria-hidden="true"
        className="bg-muted h-9 w-56 animate-pulse rounded"
      />
      <ul className="flex flex-col gap-4">
        {[0, 1, 2].map((i) => (
          <li
            key={i}
            className="border-border/60 rounded-lg border p-4"
            aria-hidden="true"
          >
            <div className="bg-muted h-4 w-32 animate-pulse rounded" />
            <div className="bg-muted mt-2 h-6 w-3/4 animate-pulse rounded" />
            <div className="bg-muted mt-2 h-4 w-1/2 animate-pulse rounded" />
          </li>
        ))}
      </ul>
      <span className="sr-only">Loading upcoming shows…</span>
    </section>
  );
}

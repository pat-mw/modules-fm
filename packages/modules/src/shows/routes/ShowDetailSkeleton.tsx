/**
 * Loading skeleton for `/shows/[showSlug]`.
 *
 * Mirrors the visual structure of `ShowPage.tsx`'s rendered hero
 * band (cover image area, date label, title, venue line, CTAs) so
 * layout doesn't jump when the real data resolves.
 */
export function ShowDetailSkeleton() {
  return (
    <section
      data-module="shows"
      data-skeleton="show-detail"
      className="mx-auto flex max-w-4xl flex-col gap-6 px-6 py-16"
    >
      <div
        aria-hidden="true"
        className="bg-muted aspect-[16/9] w-full animate-pulse rounded-lg"
      />
      <div className="flex flex-col gap-2">
        <div className="bg-muted h-4 w-40 animate-pulse rounded" />
        <div className="bg-muted h-10 w-3/4 animate-pulse rounded" />
        <div className="bg-muted h-4 w-1/2 animate-pulse rounded" />
      </div>
      <div className="flex gap-3">
        <div className="bg-muted h-10 w-32 animate-pulse rounded-md" />
        <div className="bg-muted h-10 w-32 animate-pulse rounded-md" />
      </div>
      <span className="sr-only">Loading show…</span>
    </section>
  );
}

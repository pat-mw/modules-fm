/**
 * Loading skeleton for `/music`. Server-renderable, matches the
 * placeholder layout in `MusicIndex.tsx` so the layout doesn't shift
 * when the real data resolves. Slice E updates this to match the
 * shipped discography layout.
 */
export function MusicIndexSkeleton() {
  return (
    <section
      data-module="stream"
      data-skeleton="music-index"
      className="mx-auto flex max-w-3xl flex-col gap-4 px-6 py-12"
    >
      <div
        aria-hidden="true"
        className="bg-muted h-9 w-32 animate-pulse rounded"
      />
      <div
        aria-hidden="true"
        className="bg-muted h-5 w-3/4 animate-pulse rounded"
      />
    </section>
  );
}

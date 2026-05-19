export function TrackDetailSkeleton() {
  return (
    <section
      data-module="stream"
      data-skeleton="track-detail"
      className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-12"
    >
      <div className="bg-muted h-9 w-2/3 animate-pulse rounded" />
      <div className="bg-muted h-4 w-1/2 animate-pulse rounded" />
      <div className="bg-muted h-24 w-full animate-pulse rounded" />
    </section>
  );
}

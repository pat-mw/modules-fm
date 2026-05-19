export function AlbumDetailSkeleton() {
  return (
    <section
      data-module="stream"
      data-skeleton="album-detail"
      className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-12"
    >
      <div className="grid gap-6 sm:grid-cols-[16rem_1fr]">
        <div
          aria-hidden="true"
          className="bg-muted aspect-square w-full animate-pulse rounded"
        />
        <div className="flex flex-col gap-3">
          <div className="bg-muted h-9 w-3/4 animate-pulse rounded" />
          <div className="bg-muted h-4 w-2/3 animate-pulse rounded" />
        </div>
      </div>
    </section>
  );
}

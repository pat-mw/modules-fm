'use client';

/**
 * Error boundary fallback for `/shows/[showSlug]`.
 *
 * Next.js `error.tsx` files MUST be client components — the
 * codegen prepends `'use client'` to the generated re-export
 * shim, but this component file declares it explicitly so editors
 * and IDEs surface the boundary correctly when authoring.
 *
 * Receives the standard `error` + `reset` props from Next.js: the
 * caught Error and a callback that re-runs the failed segment's
 * server fetch. The fallback renders a tenant-appropriate "we
 * couldn't load this show" copy with a retry button.
 */
export function ShowDetailError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section
      data-module="shows"
      data-error="show-detail"
      className="border-border/40 mx-auto my-8 flex max-w-3xl flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-16 text-center"
    >
      <h2 className="text-lg font-semibold">We couldn&rsquo;t load this show.</h2>
      <p className="text-muted-foreground text-sm">
        Something went wrong fetching the details. Try again, or head back to
        the upcoming list.
      </p>
      {error.digest ? (
        <p className="text-muted-foreground font-mono text-[10px] uppercase tracking-[0.15em]">
          ref {error.digest}
        </p>
      ) : null}
      <div className="mt-2 flex gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex items-center rounded-md px-4 py-2 text-sm font-medium transition-colors"
        >
          Try again
        </button>
        <a
          href="/shows"
          className="border-border hover:bg-accent inline-flex items-center rounded-md border px-4 py-2 text-sm font-medium transition-colors"
        >
          Back to shows
        </a>
      </div>
    </section>
  );
}

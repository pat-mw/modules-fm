import { cn } from '@modules-fm/ui/lib/utils';

/**
 * Compact status pill for page rows. Matches mockup 1:
 *   - `PUBLISHED` — primary-tinted with a dot.
 *   - `DRAFT` — muted outline.
 *
 * Reused in the builder canvas header (same contract). Anything with
 * `status in ('draft' | 'published')` slots in.
 */
export function PageStatusPill({
  status,
  className,
}: {
  status: 'draft' | 'published';
  className?: string;
}) {
  const isPublished = status === 'published';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase',
        isPublished
          ? 'bg-primary/10 text-primary border-primary/30 border'
          : 'text-muted-foreground border-border border',
        className,
      )}
    >
      {isPublished ? (
        <span className="bg-primary inline-block size-1.5 rounded-full" />
      ) : null}
      {status}
    </span>
  );
}

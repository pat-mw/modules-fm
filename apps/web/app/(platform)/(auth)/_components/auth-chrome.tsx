import type { ReactNode } from 'react';

/**
 * Shared chrome for the two-step onboarding surfaces (`/signup`,
 * `/welcome`) and, incidentally, the other `(auth)` routes that want
 * the same wordmark + heading treatment.
 *
 * Lives in `apps/web` rather than `packages/ui` because it composes
 * existing UI primitives + inline brand art and isn't generic enough
 * to justify adding to the shared UI package for two consumers.
 *
 * Renders (top to bottom):
 *   1. Dot-grid mark + `modules.fm` wordmark.
 *   2. Mono step tracker (e.g. "SIGN UP · STEP 1 OF 2") — omitted when
 *      `step`/`stepNumber` aren't provided so the chrome is reusable
 *      from non-onboarding routes.
 *   3. Heading (h1, large).
 *   4. Optional subtitle (muted, sm).
 *   5. `children` (the form or picker).
 */
export function AuthChrome({
  step,
  stepNumber,
  heading,
  subtitle,
  children,
}: {
  step?: string;
  stepNumber?: 1 | 2;
  heading: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const trackerText =
    step && stepNumber
      ? `${step.toUpperCase()} · STEP ${stepNumber} OF 2`
      : null;

  return (
    <div className="space-y-8">
      <Wordmark />
      <div className="space-y-2">
        {trackerText ? (
          <p className="text-primary font-mono text-[11px] tracking-[0.2em] uppercase">
            {trackerText}
          </p>
        ) : null}
        <h1 className="text-3xl leading-tight font-semibold tracking-tight">
          {heading}
        </h1>
        {subtitle ? (
          <p className="text-muted-foreground text-sm">{subtitle}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function Wordmark() {
  return (
    <div className="flex items-center gap-2">
      <DotGrid />
      <span className="text-foreground text-sm font-semibold tracking-tight">
        modules.fm
      </span>
    </div>
  );
}

function DotGrid() {
  const dots: Array<{ cx: number; cy: number }> = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      dots.push({ cx: 4 + col * 6, cy: 4 + row * 6 });
    }
  }
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      aria-hidden="true"
      className="text-primary"
    >
      <g fill="currentColor">
        {dots.map((d, i) => (
          <circle key={i} cx={d.cx} cy={d.cy} r="1.5" />
        ))}
      </g>
    </svg>
  );
}

import Link from 'next/link';

import { Button } from '@modules-fm/ui/components/button';

/**
 * Marketing landing page at `modules.fm` (root domain). This is the first
 * thing a non-tenant visitor sees. The real marketing copy / design lives
 * in a future scratchpad — this skeleton just proves the route group wires
 * up and links into auth + dashboard.
 */
export default function MarketingPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center gap-8 px-6 py-16 text-center">
      <div className="space-y-4">
        <h1 className="text-5xl font-bold tracking-tight">modules.fm</h1>
        <p className="text-muted-foreground text-xl">
          Multi-tenant white-label microsites for artists.
        </p>
      </div>
      <div className="flex gap-3">
        <Button asChild>
          <Link href="/signup">Get started</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    </main>
  );
}

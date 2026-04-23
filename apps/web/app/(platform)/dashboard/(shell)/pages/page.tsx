import { FileText } from 'lucide-react';

import { EmptyState } from '../../_components/empty-state';

export const metadata = { title: 'Pages · modules.fm' };

export default function DashboardPages() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-8 py-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Pages</h1>
        <p className="text-muted-foreground text-sm">
          Build the pages on your site by arranging blocks from your enabled
          modules.
        </p>
      </header>

      <EmptyState
        icon={FileText}
        title="Page builder coming soon"
        description={
          <>
            Your seeded <code className="font-mono text-xs">home</code> page is
            already live on your site. Once the builder lands you&apos;ll be
            able to create and edit pages here.
          </>
        }
      />
    </div>
  );
}

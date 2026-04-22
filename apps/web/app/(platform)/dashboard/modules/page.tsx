import { Blocks } from 'lucide-react';

import { EmptyState } from '../_components/empty-state';

export const metadata = { title: 'Modules · modules.fm' };

export default function DashboardModules() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-8 py-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Modules</h1>
        <p className="text-muted-foreground text-sm">
          Enable feature modules to add blocks, routes, and settings to your
          site.
        </p>
      </header>

      <EmptyState
        icon={Blocks}
        title="Module manager coming soon"
        description="The hero module is already enabled for your seeded tenant. Toggling other modules from the UI lands in the next slice."
      />
    </div>
  );
}

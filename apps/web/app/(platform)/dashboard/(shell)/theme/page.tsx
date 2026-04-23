import { Palette } from 'lucide-react';

import { EmptyState } from '../../_components/empty-state';

export const metadata = { title: 'Theme · modules.fm' };

export default function DashboardTheme() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-8 py-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Theme</h1>
        <p className="text-muted-foreground text-sm">
          Colors, fonts, and logo for your tenant site.
        </p>
      </header>

      <EmptyState
        icon={Palette}
        title="Theme editor coming soon"
        description="Once the theme editor lands you'll be able to set colors, pick a font, and upload a logo here."
      />
    </div>
  );
}

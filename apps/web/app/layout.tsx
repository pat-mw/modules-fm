import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { Providers } from './providers';
import './globals.css';
import '@modules-fm/audio-ui/styles.css';

export const metadata: Metadata = {
  title: 'modules.fm',
  description:
    'Multi-tenant white-label platform for artists to run microsites on custom domains.',
};

/**
 * Root layout for the entire app. Every request — platform, tenant microsite,
 * or API — passes through here. Route-group layouts (`(platform)`,
 * `s/[host]`) add the surfaces appropriate for each.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

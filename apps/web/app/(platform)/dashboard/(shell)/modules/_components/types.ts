/**
 * Shared `Row` shape consumed by every module-gallery variant
 * (`modules-expand-horizontal`, `modules-expand-vertical`,
 * `modules-carousel`) and the breakpoint dispatcher. Built by
 * `modules/page.tsx` once and threaded through.
 */

import type { Manifest } from '@modules-fm/module-kit';

export type ModuleCatalogStatus = 'active' | 'deprecated' | 'hidden';

export type ModuleRow = {
  slug: string;
  manifest: Manifest;
  enabled: boolean;
  /**
   * `undefined` means the module exists in code but hasn't been
   * `pnpm modules:sync`'d into the catalog yet — treat as
   * unavailable for enablement until sync runs.
   */
  catalogStatus?: ModuleCatalogStatus;
};

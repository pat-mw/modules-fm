import type { ResolvedTenant } from '@modules-fm/orpc';

export type PageStatus = 'draft' | 'published';

export type PageMeta = {
  id: string;
  slug: string;
  title: string;
  status: PageStatus;
  /** ISO string (serialisable across the RSC boundary). */
  publishedAt: string | null;
  /** ISO string. */
  updatedAt: string;
};

export type BuilderBlock = {
  id: string;
  pageId: string;
  moduleSlug: string;
  blockSlug: string;
  moduleVersion: number;
  position: number;
  config: Record<string, unknown>;
};

/**
 * Palette data is fully serialisable. React components (`Editor`,
 * `Render`) and Zod schemas live in `MODULE_REGISTRY` and are resolved
 * on the client at mount time — never passed across the RSC boundary.
 */
export type PaletteBlockEntry = {
  blockSlug: string;
  name: string;
  subtitle: string;
};

export type PaletteEntry = {
  moduleSlug: string;
  moduleName: string;
  moduleDescription: string | null;
  moduleCategory: string;
  moduleEnabled: boolean;
  blocks: PaletteBlockEntry[];
};

export type PagePickerEntry = {
  id: string;
  slug: string;
  title: string;
  status: PageStatus;
};

export type TenantHostInfo = {
  primaryHost: string;
  liveUrl: string;
};

export type BuilderProps = {
  page: PageMeta;
  initialBlocks: BuilderBlock[];
  palette: PaletteEntry[];
  pickerEntries: PagePickerEntry[];
  host: TenantHostInfo;
  tenant: ResolvedTenant;
};

export type SaveStatus =
  | { phase: 'idle' }
  | { phase: 'saving' }
  | { phase: 'saved'; at: number }
  | { phase: 'error'; message: string };

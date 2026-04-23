import type { ModuleCapabilities } from '@modules-fm/db/schema/core';

/**
 * Small pill-row summarizing what surfaces a module contributes.
 * Derived from the manifest's `capabilities` — authoritative source,
 * same shape stored on the `modules.capabilities` JSONB column.
 */
export function CapabilityBadges({ capabilities }: { capabilities: ModuleCapabilities }) {
  const badges: { label: string; present: boolean }[] = [
    { label: 'Blocks', present: (capabilities.blocks?.length ?? 0) > 0 },
    { label: 'Routes', present: Boolean(capabilities.routes) },
    {
      label: 'Server',
      present: Boolean(
        capabilities.server?.orpc ||
          capabilities.server?.webhooks?.length ||
          capabilities.server?.cron?.length,
      ),
    },
    { label: 'Settings', present: Boolean(capabilities.settings) },
  ].filter((b) => b.present);

  if (badges.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((b) => (
        <span
          key={b.label}
          className="bg-muted text-muted-foreground inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium"
        >
          {b.label}
        </span>
      ))}
    </div>
  );
}

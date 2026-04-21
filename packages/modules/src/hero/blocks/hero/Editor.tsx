'use client';

import type { BlockEditorProps } from '@modules-fm/module-kit';

import type { HeroConfig } from './schema';

/**
 * Client-side editor for the hero block.
 *
 * Deliberately unstyled / no shadcn primitives yet — the page-builder
 * chrome (framing, save state, auto-persist) is its own scratchpad.
 * The contract we're exercising here is purely the `{ config, onChange }`
 * controlled-value handshake from `BlockEditorProps<HeroConfig>`: the
 * builder owns the config state, the editor fires `onChange` with the
 * full next config, the builder persists.
 *
 * When the real builder lands, this becomes a form bound to the Zod
 * schema via `@modules-fm/ui/components/form`; the contract on the
 * outside stays identical.
 */
export function HeroEditor({ config, onChange }: BlockEditorProps<HeroConfig>) {
  return (
    <div className="flex flex-col gap-3 p-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Headline</span>
        <input
          className="rounded border px-2 py-1"
          value={config.headline}
          onChange={(e) => onChange({ ...config, headline: e.target.value })}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Subtitle</span>
        <input
          className="rounded border px-2 py-1"
          value={config.subtitle}
          onChange={(e) => onChange({ ...config, subtitle: e.target.value })}
        />
      </label>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Alignment</span>
        <select
          className="rounded border px-2 py-1"
          value={config.align}
          onChange={(e) =>
            onChange({
              ...config,
              align: e.target.value as HeroConfig['align'],
            })
          }
        >
          <option value="start">Start</option>
          <option value="center">Center</option>
          <option value="end">End</option>
        </select>
      </label>
    </div>
  );
}

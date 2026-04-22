/**
 * Pure codegen for `apps/web/vercel.json`. No side effects — returns the
 * file body as a string. Shared between:
 *
 *   - `scripts/sync.ts`        — writes the file as part of `pnpm modules:sync`
 *   - `scripts/check-vercel-json.ts` — compares against the committed file
 *     for the CI drift check (no DB involvement, runs in any CI that can
 *     run `tsx`)
 *
 * The committed `apps/web/vercel.json` is fully managed by this helper.
 * Hand edits are caught by the drift check on the next CI run — the
 * error message tells the author to run `pnpm modules:sync` locally,
 * commit, and push. If a non-cron Vercel config (rewrites, headers,
 * function config) ever needs to live here, extend this template rather
 * than hand-edit the generated file.
 *
 * JSON can't carry a comment, so the "this is generated" signal is
 * (a) this helper being the single source of truth, (b) the `$schema`
 * attribute on the emitted file giving editors schema-validation +
 * hover docs.
 */

import { MODULE_REGISTRY } from '../src/registry';

type VercelCron = { path: string; schedule: string };

/**
 * Walk every module manifest, collect declared cron jobs, map each to a
 * Vercel cron entry, and sort by path for diff stability. Cron path
 * format is `/api/cron/<moduleSlug>.<cronSlug>` — same convention the
 * `apps/web/app/api/cron/[jobSlug]/route.ts` handler will consume.
 */
export function buildVercelJsonFile(): { body: string; crons: VercelCron[] } {
  const crons: VercelCron[] = Object.entries(MODULE_REGISTRY)
    .flatMap(([slug, mod]) =>
      (mod.manifest.capabilities.server?.cron ?? []).map((job) => ({
        path: `/api/cron/${slug}.${job.slug}`,
        schedule: job.schedule,
      })),
    )
    .sort((a, b) => a.path.localeCompare(b.path));

  const body =
    JSON.stringify(
      {
        $schema: 'https://openapi.vercel.sh/vercel.json',
        crons,
      },
      null,
      2,
    ) + '\n';

  return { body, crons };
}

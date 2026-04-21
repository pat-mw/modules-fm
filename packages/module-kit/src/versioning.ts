/**
 * Block-config migration helpers.
 *
 * Why this exists: `page_blocks.config` is a JSONB column stamped with
 * the current `modules.version` at insert time (stored in
 * `page_blocks.module_version`). When a module bumps `manifest.version`
 * because a block's Zod schema changed in a breaking way, old config
 * rows on disk still conform to the *previous* shape. Rather than run a
 * table-wide DB migration every version bump, the page-builder runtime
 * reads the stored config and walks it forward through in-memory
 * migrations just before handing it to `BlockDef.schema.safeParse`.
 *
 * The contract:
 *
 *   const migrations = [
 *     defineMigration<V1, V2>({
 *       from: 1, to: 2,
 *       migrate: (v1) => ({ ...v1, align: 'center' }),
 *     }),
 *     defineMigration<V2, V3>({
 *       from: 2, to: 3,
 *       migrate: (v2) => ({ title: v2.title, subtitle: v2.sub }),
 *     }),
 *   ];
 *
 *   const current = runMigrations(storedVersion, manifest.version, config, migrations);
 *
 * `runMigrations` walks `migrations` in order, requiring each step's
 * `from` to match the previous step's `to`. A gap (e.g. storedVersion=1,
 * target=3, but only migration from→2 exists) throws — silently
 * skipping would corrupt data. Downgrades (stored > target) also throw.
 *
 * `defineMigration` is an identity helper purely for inference: a caller
 * gets `TFrom`/`TTo` pinned through `migrate` so the function body
 * typechecks against the actual config shapes.
 *
 * See architecture.md §7 "Versioning".
 */

export type Migration<TFrom = unknown, TTo = unknown> = {
  /** Version the input config conforms to. */
  from: number;
  /** Version the output config conforms to. Must be > `from`. */
  to: number;
  /** Pure function that rewrites a `TFrom`-shaped config to `TTo`. */
  migrate: (config: TFrom) => TTo;
};

/**
 * Identity helper for declaring a migration with inferred `TFrom`/`TTo`
 * flowing from the caller's literal types through to `migrate`.
 */
export function defineMigration<TFrom, TTo>(
  m: Migration<TFrom, TTo>,
): Migration<TFrom, TTo> {
  return m;
}

/**
 * Walk migrations in sequence, upgrading `config` from `storedVersion`
 * to `targetVersion`.
 *
 * - No-op when `storedVersion === targetVersion`.
 * - Throws on downgrade (`storedVersion > targetVersion`) — the kit
 *   intentionally doesn't support rollback; if an artist is loading a
 *   page with a block newer than the deployed module, the safer posture
 *   is to surface the mismatch loudly than to drop fields.
 * - Throws if no migration registers the current `from` version on the
 *   walk — gaps are silent data corruption otherwise.
 *
 * Runtime: O(n²) over the migration array in the worst case, which is
 * fine since module migration chains are typically 1–3 steps deep.
 *
 * Typed as `readonly Migration<any, any>[]` — migration chains are
 * heterogeneous (each step has its own `TFrom`/`TTo`), so there's no
 * single generic instantiation that fits all elements. `Migration<any,
 * any>` accepts any step while still allowing the module author to
 * define each individual migration with precise shape inference via
 * `defineMigration<TFrom, TTo>`.
 */
export function runMigrations(
  storedVersion: number,
  targetVersion: number,
  config: unknown,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  migrations: readonly Migration<any, any>[],
): unknown {
  if (storedVersion === targetVersion) return config;
  if (storedVersion > targetVersion) {
    throw new Error(
      `Cannot downgrade block config from v${storedVersion} to v${targetVersion}`,
    );
  }

  let current = config;
  let version = storedVersion;
  while (version < targetVersion) {
    const next = migrations.find((m) => m.from === version);
    if (!next) {
      throw new Error(
        `Missing block-config migration from v${version} (target v${targetVersion})`,
      );
    }
    if (next.to <= next.from) {
      throw new Error(
        `Invalid migration: from=${next.from} must be < to=${next.to}`,
      );
    }
    current = next.migrate(current);
    version = next.to;
  }

  return current;
}

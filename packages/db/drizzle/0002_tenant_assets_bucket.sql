-- Sets up the `tenant-assets` Supabase Storage bucket and the RLS
-- policies tenant uploads route through.
--
-- Storage path scheme: `tenants/<tenantId>/<assetId>.<ext>`. Public
-- read for delivery (artist gig covers, future bio photos, etc. are
-- public-facing by nature). Writes / deletes restricted to authenticated
-- users who hold a `tenant_members` row for the tenant in the path.
--
-- Drizzle doesn't model the `storage.*` schema, so this migration is
-- hand-authored. Idempotent: bucket insert uses ON CONFLICT, policies
-- DROP-IF-EXISTS before CREATE.

-- Bucket row. `public = true` makes objects readable via the public
-- URL `<supabase>/storage/v1/object/public/tenant-assets/<path>` —
-- exactly what `next/image` consumes via `images.remotePatterns`.
INSERT INTO storage.buckets (id, name, public)
VALUES ('tenant-assets', 'tenant-assets', true)
ON CONFLICT (id) DO NOTHING;

-- Read policy: anyone (anon + authenticated). Public bucket means the
-- artist's site visitors can fetch images without auth. RLS still has
-- to allow it explicitly because policies override the bucket flag.
DROP POLICY IF EXISTS "tenant_assets_read" ON storage.objects;
CREATE POLICY "tenant_assets_read"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'tenant-assets');

-- Insert policy: authenticated user must hold a `tenant_members` row
-- for the tenant id encoded in the storage path's second segment.
-- Path layout: `tenants/<tenantId>/<assetId>.<ext>`, so segment [1] is
-- always `tenants`, segment [2] is the tenant UUID.
--
-- `storage.foldername(name)` returns the path components excluding the
-- last (file name) segment. The `[1]` / `[2]` indices are 1-based per
-- Postgres array semantics.
DROP POLICY IF EXISTS "tenant_assets_insert" ON storage.objects;
CREATE POLICY "tenant_assets_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'tenant-assets'
    AND (storage.foldername(name))[1] = 'tenants'
    AND EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = ((storage.foldername(name))[2])::uuid
        AND tm.user_id = auth.uid()
    )
  );

-- Delete policy: same membership check as insert. Updates aren't
-- exposed to clients (the orpc layer always deletes + re-uploads on
-- replace), so no UPDATE policy.
DROP POLICY IF EXISTS "tenant_assets_delete" ON storage.objects;
CREATE POLICY "tenant_assets_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'tenant-assets'
    AND (storage.foldername(name))[1] = 'tenants'
    AND EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = ((storage.foldername(name))[2])::uuid
        AND tm.user_id = auth.uid()
    )
  );

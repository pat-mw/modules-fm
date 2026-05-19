-- Sets up the `tenant-audio` Supabase Storage bucket — the private
-- counterpart to `tenant-assets`. Hosts every audio file the
-- `stream` module manages, regardless of `m_stream_tracks.visibility`.
--
-- Storage path scheme: `tenants/<tenantId>/<assetId>.<ext>` — same
-- shape as `tenant-assets` so the `assetsRouter.signUpload` /
-- `register` flow extends mechanically once slice G ships audio
-- mime types in the allow-list.
--
-- Privacy posture (per scratchpads/stream/update_16_streaming-spec.md §5.1):
--   - bucket is `public = false` — anonymous URLs at
--     `<supabase>/storage/v1/object/public/tenant-audio/...` will not
--     resolve. Audio reads route through `signAudioReadUrl()`, which
--     issues short-TTL signed URLs from the service-role admin client.
--   - no SELECT policy. The signed-URL flow operates on the storage
--     server's `?token=` path, which bypasses object-level RLS.
--   - INSERT / DELETE policies match `tenant-assets`: defense-in-depth
--     against direct authenticated-user writes that bypass the oRPC
--     layer. Service-role uploads (the canonical path via
--     `createSignedUploadUrl`) bypass RLS regardless.
--
-- Drizzle doesn't model the `storage.*` schema, so this migration is
-- hand-authored. Idempotent: bucket insert uses ON CONFLICT, policies
-- DROP-IF-EXISTS before CREATE.

INSERT INTO storage.buckets (id, name, public)
VALUES ('tenant-audio', 'tenant-audio', false)
ON CONFLICT (id) DO NOTHING;

-- Insert policy: authenticated user must hold a `tenant_members` row
-- for the tenant id encoded in the storage path's second segment.
-- Same shape as `tenant_assets_insert` — direct copy with the bucket
-- id swapped.
DROP POLICY IF EXISTS "tenant_audio_insert" ON storage.objects;
CREATE POLICY "tenant_audio_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'tenant-audio'
    AND (storage.foldername(name))[1] = 'tenants'
    AND EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = ((storage.foldername(name))[2])::uuid
        AND tm.user_id = auth.uid()
    )
  );

-- Delete policy: same membership check as insert. Updates aren't
-- exposed to clients; replace = delete + re-upload through oRPC.
DROP POLICY IF EXISTS "tenant_audio_delete" ON storage.objects;
CREATE POLICY "tenant_audio_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'tenant-audio'
    AND (storage.foldername(name))[1] = 'tenants'
    AND EXISTS (
      SELECT 1 FROM public.tenant_members tm
      WHERE tm.tenant_id = ((storage.foldername(name))[2])::uuid
        AND tm.user_id = auth.uid()
    )
  );

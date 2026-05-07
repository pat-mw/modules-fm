CREATE TYPE "public"."stream_share_link_scope" AS ENUM('track', 'album');--> statement-breakpoint
CREATE TABLE "m_stream_share_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"scope" "stream_share_link_scope" NOT NULL,
	"track_id" uuid,
	"album_id" uuid,
	"version_id" uuid,
	"label" text,
	"expires_at" timestamp with time zone,
	"access_count" integer DEFAULT 0 NOT NULL,
	"last_accessed_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "m_stream_share_links_target_check" CHECK ((
        ("m_stream_share_links"."scope" = 'track' AND "m_stream_share_links"."track_id" IS NOT NULL AND "m_stream_share_links"."album_id" IS NULL)
        OR
        ("m_stream_share_links"."scope" = 'album' AND "m_stream_share_links"."album_id" IS NOT NULL AND "m_stream_share_links"."track_id" IS NULL)
      ))
);
--> statement-breakpoint
ALTER TABLE "m_stream_share_links" ADD CONSTRAINT "m_stream_share_links_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "m_stream_share_links" ADD CONSTRAINT "m_stream_share_links_track_id_m_stream_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."m_stream_tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "m_stream_share_links" ADD CONSTRAINT "m_stream_share_links_album_id_m_stream_albums_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."m_stream_albums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "m_stream_share_links_tenant_idx" ON "m_stream_share_links" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "m_stream_share_links_track_idx" ON "m_stream_share_links" USING btree ("track_id");--> statement-breakpoint
CREATE INDEX "m_stream_share_links_album_idx" ON "m_stream_share_links" USING btree ("album_id");
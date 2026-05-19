CREATE TYPE "public"."stream_visibility" AS ENUM('public', 'private');--> statement-breakpoint
CREATE TABLE "m_stream_albums" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"release_date" date,
	"genre" text,
	"description" text,
	"accent" text DEFAULT '#888888' NOT NULL,
	"external_links" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"cover_asset_id" uuid,
	"position" integer DEFAULT 0 NOT NULL,
	"visibility" "stream_visibility" DEFAULT 'public' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "m_stream_tracks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"album_id" uuid,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"position" integer,
	"duration_sec" integer,
	"audio_asset_id" uuid,
	"cover_asset_id" uuid,
	"visibility" "stream_visibility" DEFAULT 'public' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "m_stream_albums" ADD CONSTRAINT "m_stream_albums_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "m_stream_tracks" ADD CONSTRAINT "m_stream_tracks_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "m_stream_tracks" ADD CONSTRAINT "m_stream_tracks_album_id_m_stream_albums_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."m_stream_albums"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "m_stream_albums_tenant_slug_idx" ON "m_stream_albums" USING btree ("tenant_id","slug");--> statement-breakpoint
CREATE INDEX "m_stream_albums_tenant_order_idx" ON "m_stream_albums" USING btree ("tenant_id","release_date","position");--> statement-breakpoint
CREATE UNIQUE INDEX "m_stream_tracks_tenant_slug_idx" ON "m_stream_tracks" USING btree ("tenant_id","slug");--> statement-breakpoint
CREATE INDEX "m_stream_tracks_tenant_album_pos_idx" ON "m_stream_tracks" USING btree ("tenant_id","album_id","position");
CREATE TABLE "m_shows_shows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"venue" text NOT NULL,
	"city" text NOT NULL,
	"country" text,
	"description" text,
	"ticket_url" text,
	"cover_asset_id" uuid,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "m_shows_shows" ADD CONSTRAINT "m_shows_shows_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "m_shows_shows_tenant_slug_idx" ON "m_shows_shows" USING btree ("tenant_id","slug");--> statement-breakpoint
CREATE INDEX "m_shows_shows_tenant_order_idx" ON "m_shows_shows" USING btree ("tenant_id","position","starts_at");
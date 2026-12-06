CREATE TABLE "item_daily_stats" (
	"item_id" bigint NOT NULL,
	"day" date DEFAULT current_date NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	"downloads" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "item_daily_stats_item_id_day_pk" PRIMARY KEY("item_id","day")
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"slug" varchar(80) NOT NULL,
	"owner_id" bigint,
	"title" varchar(200) NOT NULL,
	"creator" varchar(200),
	"description" text,
	"type" text NOT NULL,
	"language" varchar(10) DEFAULT 'en' NOT NULL,
	"year" smallint,
	"license" varchar(40) NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"rejection_reason" varchar(500),
	"sha256" char(64) NOT NULL,
	"size_bytes" bigint NOT NULL,
	"mime" varchar(100) NOT NULL,
	"original_filename" varchar(255),
	"view_count" integer DEFAULT 0 NOT NULL,
	"download_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"search_vector" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(creator, '')), 'B') ||
        setweight(to_tsvector('english', oa_tags_text(tags)), 'B') ||
        setweight(to_tsvector('english', coalesce(description, '')), 'C')) STORED,
	CONSTRAINT "items_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "resources" (
	"sha256" char(64) PRIMARY KEY NOT NULL,
	"mime" varchar(100) NOT NULL,
	"size_bytes" bigint NOT NULL,
	"storage_path" text NOT NULL,
	"refcount" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "item_daily_stats" ADD CONSTRAINT "item_daily_stats_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_sha256_resources_sha256_fk" FOREIGN KEY ("sha256") REFERENCES "public"."resources"("sha256") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_daily_stats_day_idx" ON "item_daily_stats" USING btree ("day");--> statement-breakpoint
CREATE INDEX "items_search_idx" ON "items" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "items_title_creator_trgm_idx" ON "items" USING gin (("title" || ' ' || coalesce("creator", '')) gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "items_status_published_idx" ON "items" USING btree ("status","published_at");--> statement-breakpoint
CREATE INDEX "items_status_type_idx" ON "items" USING btree ("status","type","published_at");--> statement-breakpoint
CREATE INDEX "items_status_views_idx" ON "items" USING btree ("status","view_count");--> statement-breakpoint
CREATE INDEX "items_owner_idx" ON "items" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "items_tags_idx" ON "items" USING gin ("tags");
CREATE TABLE "archive_exclusions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"host" varchar(253) NOT NULL,
	"reason" varchar(500),
	"created_by" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "captures" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" bigint,
	"url" text NOT NULL,
	"url_key" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"error" varchar(500),
	"attempts" smallint DEFAULT 0 NOT NULL,
	"run_after" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"snapshot_id" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "snapshots" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"url_key" text NOT NULL,
	"host" varchar(253) NOT NULL,
	"final_url" text NOT NULL,
	"captured_at" timestamp with time zone DEFAULT now() NOT NULL,
	"http_status" smallint NOT NULL,
	"title" varchar(300),
	"html_sha256" char(64) NOT NULL,
	"screenshot_sha256" char(64),
	"text" text DEFAULT '' NOT NULL,
	"manifest" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"total_bytes" bigint DEFAULT 0 NOT NULL,
	"captured_by" bigint,
	"hidden" boolean DEFAULT false NOT NULL,
	"hidden_reason" varchar(500)
);
--> statement-breakpoint
ALTER TABLE "archive_exclusions" ADD CONSTRAINT "archive_exclusions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "captures" ADD CONSTRAINT "captures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "captures" ADD CONSTRAINT "captures_snapshot_id_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."snapshots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshots" ADD CONSTRAINT "snapshots_html_sha256_resources_sha256_fk" FOREIGN KEY ("html_sha256") REFERENCES "public"."resources"("sha256") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshots" ADD CONSTRAINT "snapshots_screenshot_sha256_resources_sha256_fk" FOREIGN KEY ("screenshot_sha256") REFERENCES "public"."resources"("sha256") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "snapshots" ADD CONSTRAINT "snapshots_captured_by_users_id_fk" FOREIGN KEY ("captured_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "archive_exclusions_host_idx" ON "archive_exclusions" USING btree ("host");--> statement-breakpoint
CREATE INDEX "captures_queue_idx" ON "captures" USING btree ("status","run_after");--> statement-breakpoint
CREATE INDEX "captures_user_idx" ON "captures" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "snapshots_key_time_idx" ON "snapshots" USING btree ("url_key","captured_at");--> statement-breakpoint
CREATE INDEX "snapshots_host_idx" ON "snapshots" USING btree ("host");--> statement-breakpoint
CREATE INDEX "snapshots_time_idx" ON "snapshots" USING btree ("captured_at");
CREATE TABLE "capture_schedules" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" bigint NOT NULL,
	"url" text NOT NULL,
	"url_key" text NOT NULL,
	"frequency" text NOT NULL,
	"next_run_at" timestamp with time zone NOT NULL,
	"last_run_at" timestamp with time zone,
	"failures" smallint DEFAULT 0 NOT NULL,
	"paused_at" timestamp with time zone,
	"paused_reason" varchar(300),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "captures" ADD COLUMN "schedule_id" bigint;--> statement-breakpoint
ALTER TABLE "capture_schedules" ADD CONSTRAINT "capture_schedules_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "capture_schedules_user_url_idx" ON "capture_schedules" USING btree ("user_id","url_key");--> statement-breakpoint
CREATE INDEX "capture_schedules_due_idx" ON "capture_schedules" USING btree ("next_run_at") WHERE paused_at IS NULL;--> statement-breakpoint
ALTER TABLE "captures" ADD CONSTRAINT "captures_schedule_id_capture_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."capture_schedules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "captures_schedule_idx" ON "captures" USING btree ("schedule_id");
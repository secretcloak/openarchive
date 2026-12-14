CREATE TABLE "study_sessions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"label" varchar(10) NOT NULL,
	"invite_hash" char(64) NOT NULL,
	"token_hash" char(64),
	"status" text DEFAULT 'invited' NOT NULL,
	"device" varchar(40),
	"current_task" smallint DEFAULT 1 NOT NULL,
	"task_started_at" timestamp with time zone,
	"test_user_id" bigint,
	"test_username" varchar(30),
	"test_password" varchar(40),
	"sus" smallint[],
	"liked" varchar(2000),
	"confusing" varchar(2000),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "study_tasks" (
	"session_id" bigint NOT NULL,
	"task" smallint NOT NULL,
	"outcome" text NOT NULL,
	"seconds" integer NOT NULL,
	"ease" smallint,
	"confirmed" boolean,
	"answer" varchar(1000),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "study_tasks_session_id_task_pk" PRIMARY KEY("session_id","task")
);
--> statement-breakpoint
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_test_user_id_users_id_fk" FOREIGN KEY ("test_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_tasks" ADD CONSTRAINT "study_tasks_session_id_study_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."study_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "study_sessions_invite_idx" ON "study_sessions" USING btree ("invite_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "study_sessions_token_idx" ON "study_sessions" USING btree ("token_hash");
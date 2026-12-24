CREATE TABLE "file_blobs" (
	"sha256" char(64) PRIMARY KEY NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

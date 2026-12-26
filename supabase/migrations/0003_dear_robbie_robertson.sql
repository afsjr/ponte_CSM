CREATE TABLE "idempotency_key" (
	"key" varchar(128) PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"action" varchar(100) NOT NULL,
	"request_hash" varchar(64) NOT NULL,
	"status" varchar(20) NOT NULL,
	"response" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_idempotency_expires_at" ON "idempotency_key" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_idempotency_user_action" ON "idempotency_key" USING btree ("user_id","action");
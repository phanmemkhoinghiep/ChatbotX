ALTER TABLE "Inbox" ADD COLUMN IF NOT EXISTS "timeoutConfigEnabled" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "Inbox" ADD COLUMN IF NOT EXISTS "preferHumanFirst" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE "Inbox" ADD COLUMN IF NOT EXISTS "humanReplyTimeoutSeconds" integer;
--> statement-breakpoint
ALTER TABLE "Inbox" ADD COLUMN IF NOT EXISTS "aiTimeoutSeconds" integer;
--> statement-breakpoint
ALTER TABLE "Inbox" ADD COLUMN IF NOT EXISTS "totalTimeoutSeconds" integer;
--> statement-breakpoint
ALTER TABLE "Inbox" ADD COLUMN IF NOT EXISTS "timeoutDefaultReplyFlowId" bigint;
--> statement-breakpoint
ALTER TABLE "Inbox" DROP CONSTRAINT IF EXISTS "Inbox_timeoutDefaultReplyFlowId_Flow_id_fk";
--> statement-breakpoint
ALTER TABLE "Inbox" ADD CONSTRAINT "Inbox_timeoutDefaultReplyFlowId_Flow_id_fk" FOREIGN KEY ("timeoutDefaultReplyFlowId") REFERENCES "public"."Flow"("id") ON DELETE set null ON UPDATE cascade;
--> statement-breakpoint
ALTER TABLE "Inbox" DROP CONSTRAINT IF EXISTS "Inbox_timeout_config_check";
--> statement-breakpoint
ALTER TABLE "Inbox" ADD CONSTRAINT "Inbox_timeout_config_check" CHECK (
  ("humanReplyTimeoutSeconds" IS NULL OR "humanReplyTimeoutSeconds" > 0)
  AND ("aiTimeoutSeconds" IS NULL OR "aiTimeoutSeconds" > 0)
  AND (
    "totalTimeoutSeconds" IS NULL
    OR (
      "humanReplyTimeoutSeconds" IS NOT NULL
      AND "aiTimeoutSeconds" IS NOT NULL
      AND "totalTimeoutSeconds" >= ("humanReplyTimeoutSeconds" + "aiTimeoutSeconds")
    )
  )
  AND (
    NOT "timeoutConfigEnabled"
    OR (
      "humanReplyTimeoutSeconds" IS NOT NULL
      AND "aiTimeoutSeconds" IS NOT NULL
      AND "totalTimeoutSeconds" IS NOT NULL
    )
  )
);

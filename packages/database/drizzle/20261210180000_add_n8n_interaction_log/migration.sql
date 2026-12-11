DO $$ BEGIN
  CREATE TYPE "public"."n8nInteractionDirection" AS ENUM('inbound', 'outbound', 'workflow');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."n8nInteractionSenderType" AS ENUM('user', 'bot', 'api', 'contact', 'system');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."n8nInteractionStatus" AS ENUM('success', 'failed', 'pending');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "N8nInteractionLog" (
  "id" bigint PRIMARY KEY NOT NULL,
  "createdAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "updatedAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "workspaceId" bigint NOT NULL,
  "inboxId" bigint,
  "contactId" bigint,
  "conversationId" bigint,
  "pipelineItemId" bigint,
  "userId" bigint,
  "senderType" "public"."n8nInteractionSenderType" DEFAULT 'system' NOT NULL,
  "direction" "public"."n8nInteractionDirection" NOT NULL,
  "channel" text DEFAULT 'api' NOT NULL,
  "workflowId" text,
  "workflowName" text,
  "executionId" text,
  "action" text NOT NULL,
  "content" text,
  "status" "public"."n8nInteractionStatus" DEFAULT 'success' NOT NULL,
  "errorMessage" text,
  "latencyMs" integer,
  "occurredAt" timestamp(6) with time zone DEFAULT now() NOT NULL,
  "metadata" jsonb,
  CONSTRAINT "N8nInteractionLog_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "public"."Workspace"("id") ON DELETE cascade ON UPDATE cascade,
  CONSTRAINT "N8nInteractionLog_inboxId_fkey" FOREIGN KEY ("inboxId") REFERENCES "public"."Inbox"("id") ON DELETE set null ON UPDATE cascade,
  CONSTRAINT "N8nInteractionLog_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "public"."Contact"("id") ON DELETE set null ON UPDATE cascade,
  CONSTRAINT "N8nInteractionLog_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "public"."Conversation"("id") ON DELETE set null ON UPDATE cascade,
  CONSTRAINT "N8nInteractionLog_pipelineItemId_fkey" FOREIGN KEY ("pipelineItemId") REFERENCES "public"."PipelineItem"("id") ON DELETE set null ON UPDATE cascade,
  CONSTRAINT "N8nInteractionLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "N8nInteractionLog_workspaceId_occurredAt_idx" ON "N8nInteractionLog" USING btree ("workspaceId", "occurredAt" DESC, "id" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "N8nInteractionLog_workspaceId_userId_occurredAt_idx" ON "N8nInteractionLog" USING btree ("workspaceId", "userId", "occurredAt" DESC) WHERE ("userId" IS NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "N8nInteractionLog_workspaceId_workflowName_occurredAt_idx" ON "N8nInteractionLog" USING btree ("workspaceId", "workflowName", "occurredAt" DESC) WHERE ("workflowName" IS NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "N8nInteractionLog_workspaceId_contactId_occurredAt_idx" ON "N8nInteractionLog" USING btree ("workspaceId", "contactId", "occurredAt" DESC) WHERE ("contactId" IS NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "N8nInteractionLog_userId_idx" ON "N8nInteractionLog" USING btree ("userId") WHERE ("userId" IS NOT NULL);

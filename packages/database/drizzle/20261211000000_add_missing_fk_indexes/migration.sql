CREATE INDEX IF NOT EXISTS "N8nInteractionLog_inboxId_idx" ON "N8nInteractionLog" USING btree ("inboxId") WHERE ("inboxId" IS NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "N8nInteractionLog_conversationId_idx" ON "N8nInteractionLog" USING btree ("conversationId") WHERE ("conversationId" IS NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "N8nInteractionLog_pipelineItemId_idx" ON "N8nInteractionLog" USING btree ("pipelineItemId") WHERE ("pipelineItemId" IS NOT NULL);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "Inbox_timeoutDefaultReplyFlowId_idx" ON "Inbox" USING btree ("timeoutDefaultReplyFlowId") WHERE ("timeoutDefaultReplyFlowId" IS NOT NULL);

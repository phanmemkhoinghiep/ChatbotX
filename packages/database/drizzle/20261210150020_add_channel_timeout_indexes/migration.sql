CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "ContactOnSmartDelay_humanReplyTimeout_active_key" ON "ContactOnSmartDelay" USING btree ("workspaceId","conversationId") WHERE "status" NOT IN ('completed', 'failed', 'canceled') AND "type" = 'humanReplyTimeout';
--> statement-breakpoint
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "ContactOnSmartDelay_channelTotalTimeout_active_key" ON "ContactOnSmartDelay" USING btree ("workspaceId","conversationId") WHERE "status" NOT IN ('completed', 'failed', 'canceled') AND "type" = 'channelTotalTimeout';

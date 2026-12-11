import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core"
import type { InboxDisconnectReason } from "../partials/conversation"
import {
  bigintAsString,
  sharedColumns,
  timestampConfig,
} from "../partials/shared"
import { flowModel } from "./flow"
import { workspaceModel } from "./workspace"

export const inboxModel = pgTable(
  "Inbox",
  {
    ...sharedColumns,
    name: text().notNull(),
    channel: text().notNull(),
    sourceId: text().notNull(),
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    status: text().notNull().default("connected"),
    markReadOnOutbound: boolean().notNull().default(false),
    disconnectedAt: timestamp(timestampConfig),
    disconnectReason: text().$type<InboxDisconnectReason>(),
    // Last time conversation-routing traffic (standby, handover, context or a
    // rejected send) was seen on this inbox. The inbox counts as multi-responder
    // while this is within THREAD_CONTROL_INBOX_ACTIVE_MS; it decays on its own.
    threadControlSeenAt: timestamp(timestampConfig),
    // Per-channel KPI timeout configuration (CRM central timeout orchestration):
    // when enabled, human agents get `humanReplyTimeoutSeconds` to answer first
    // (if `preferHumanFirst` or bot is paused); on breach, CRM hands over to
    // the AI Agent (`aiTimeoutSeconds`); if AI also fails, CRM waits until
    // `totalTimeoutSeconds` and sends `timeoutDefaultReplyFlowId` (or workspace
    // default reply). `totalTimeoutSeconds` must be >= `human + ai`.
    timeoutConfigEnabled: boolean().notNull().default(false),
    preferHumanFirst: boolean().notNull().default(true),
    humanReplyTimeoutSeconds: integer(),
    aiTimeoutSeconds: integer(),
    totalTimeoutSeconds: integer(),
    timeoutDefaultReplyFlowId: bigintAsString().references(() => flowModel.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
  },
  (table) => [
    index("Inbox_workspaceId_idx").using(
      "btree",
      table.workspaceId.asc().nullsLast(),
    ),
    uniqueIndex("Inbox_workspaceId_channel_sourceId_key").using(
      "btree",
      table.workspaceId.asc().nullsLast(),
      table.channel.asc().nullsLast(),
      table.sourceId.asc().nullsLast(),
    ),
    check(
      "Inbox_timeout_config_check",
      sql`(${table.humanReplyTimeoutSeconds} IS NULL OR ${table.humanReplyTimeoutSeconds} > 0) AND (${table.aiTimeoutSeconds} IS NULL OR ${table.aiTimeoutSeconds} > 0) AND (${table.totalTimeoutSeconds} IS NULL OR (${table.humanReplyTimeoutSeconds} IS NOT NULL AND ${table.aiTimeoutSeconds} IS NOT NULL AND ${table.totalTimeoutSeconds} >= (${table.humanReplyTimeoutSeconds} + ${table.aiTimeoutSeconds}))) AND (NOT ${table.timeoutConfigEnabled} OR (${table.humanReplyTimeoutSeconds} IS NOT NULL AND ${table.aiTimeoutSeconds} IS NOT NULL AND ${table.totalTimeoutSeconds} IS NOT NULL))`,
    ),
  ],
)

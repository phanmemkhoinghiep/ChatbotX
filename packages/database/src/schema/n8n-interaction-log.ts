import { sql } from "drizzle-orm"
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core"
import {
  type N8nInteractionDirection,
  type N8nInteractionMetadata,
  type N8nInteractionSenderType,
  type N8nInteractionStatus,
  n8nInteractionDirections,
  n8nInteractionSenderTypes,
  n8nInteractionStatuses,
} from "../partials/n8n-log"
import {
  bigintAsString,
  sharedColumns,
  timestampConfig,
} from "../partials/shared"
import { userModel } from "./auth-user"
import { contactModel } from "./contact"
import { conversationModel } from "./conversation"
import { inboxModel } from "./inbox"
import { pipelineItemModel } from "./pipeline"
import { workspaceModel } from "./workspace"

export const n8nInteractionDirectionEnum = pgEnum(
  "n8nInteractionDirection",
  n8nInteractionDirections.options as [
    N8nInteractionDirection,
    ...N8nInteractionDirection[],
  ],
)

export const n8nInteractionSenderTypeEnum = pgEnum(
  "n8nInteractionSenderType",
  n8nInteractionSenderTypes.options as [
    N8nInteractionSenderType,
    ...N8nInteractionSenderType[],
  ],
)

export const n8nInteractionStatusEnum = pgEnum(
  "n8nInteractionStatus",
  n8nInteractionStatuses.options as [
    N8nInteractionStatus,
    ...N8nInteractionStatus[],
  ],
)

/**
 * Closed-loop audit & performance trail for every interaction crossing
 * between ChatbotX and n8n (3rd-party API channels, Gmail/Email bridges,
 * outbound human/AI replies, and Trigger n8n automation nodes).
 */
export const n8nInteractionLogModel = pgTable(
  "N8nInteractionLog",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
        name: "N8nInteractionLog_workspaceId_fkey",
      }),
    inboxId: bigintAsString().references(() => inboxModel.id, {
      onDelete: "set null",
      onUpdate: "cascade",
      name: "N8nInteractionLog_inboxId_fkey",
    }),
    contactId: bigintAsString().references(() => contactModel.id, {
      onDelete: "set null",
      onUpdate: "cascade",
      name: "N8nInteractionLog_contactId_fkey",
    }),
    conversationId: bigintAsString().references(() => conversationModel.id, {
      onDelete: "set null",
      onUpdate: "cascade",
      name: "N8nInteractionLog_conversationId_fkey",
    }),
    pipelineItemId: bigintAsString().references(() => pipelineItemModel.id, {
      onDelete: "set null",
      onUpdate: "cascade",
      name: "N8nInteractionLog_pipelineItemId_fkey",
    }),
    userId: bigintAsString().references(() => userModel.id, {
      onDelete: "set null",
      onUpdate: "cascade",
      name: "N8nInteractionLog_userId_fkey",
    }),
    senderType: n8nInteractionSenderTypeEnum().notNull().default("system"),
    direction: n8nInteractionDirectionEnum().notNull(),
    channel: text().notNull().default("api"),
    workflowId: text(),
    workflowName: text(),
    executionId: text(),
    action: text().notNull(),
    content: text(),
    status: n8nInteractionStatusEnum().notNull().default("success"),
    errorMessage: text(),
    latencyMs: integer(),
    occurredAt: timestamp(timestampConfig).defaultNow().notNull(),
    metadata: jsonb().$type<N8nInteractionMetadata>(),
  },
  (table) => [
    index("N8nInteractionLog_workspaceId_occurredAt_idx").using(
      "btree",
      table.workspaceId.asc(),
      table.occurredAt.desc(),
      table.id.desc(),
    ),
    index("N8nInteractionLog_workspaceId_userId_occurredAt_idx")
      .using(
        "btree",
        table.workspaceId.asc(),
        table.userId.asc(),
        table.occurredAt.desc(),
      )
      .where(sql`${table.userId} IS NOT NULL`),
    index("N8nInteractionLog_workspaceId_workflowName_occurredAt_idx")
      .using(
        "btree",
        table.workspaceId.asc(),
        table.workflowName.asc(),
        table.occurredAt.desc(),
      )
      .where(sql`${table.workflowName} IS NOT NULL`),
    index("N8nInteractionLog_workspaceId_contactId_occurredAt_idx")
      .using(
        "btree",
        table.workspaceId.asc(),
        table.contactId.asc(),
        table.occurredAt.desc(),
      )
      .where(sql`${table.contactId} IS NOT NULL`),
    index("N8nInteractionLog_userId_idx")
      .on(table.userId)
      .where(sql`${table.userId} IS NOT NULL`),
  ],
)

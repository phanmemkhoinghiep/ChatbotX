import {
  n8nInteractionDirections,
  n8nInteractionMetadataSchema,
  n8nInteractionSenderTypes,
  n8nInteractionStatuses,
} from "@chatbotx.io/database/partials"
import { z } from "zod"

export const createN8nInteractionLogSchema = z.object({
  workspaceId: z.string().min(1),
  inboxId: z.string().min(1).nullish(),
  contactId: z.string().min(1).nullish(),
  conversationId: z.string().min(1).nullish(),
  pipelineItemId: z.string().min(1).nullish(),
  userId: z.string().min(1).nullish(),
  userEmail: z.string().email().nullish(),
  senderType: n8nInteractionSenderTypes.optional().default("system"),
  direction: n8nInteractionDirections,
  channel: z.string().min(1).max(64).optional().default("api"),
  workflowId: z.string().min(1).max(200).nullish(),
  workflowName: z.string().min(1).max(300).nullish(),
  executionId: z.string().min(1).max(200).nullish(),
  action: z.string().min(1).max(120),
  content: z.string().nullish(),
  status: n8nInteractionStatuses.optional().default("success"),
  errorMessage: z.string().max(1000).nullish(),
  latencyMs: z.number().int().min(0).max(3_600_000).nullish(),
  occurredAt: z.union([z.date(), z.string().datetime({ offset: true })]).nullish(),
  metadata: n8nInteractionMetadataSchema.nullish(),
})

export type CreateN8nInteractionLogInput = z.input<
  typeof createN8nInteractionLogSchema
>

export const listN8nInteractionLogsSchema = z.object({
  workspaceId: z.string().min(1),
  userId: z.string().min(1).optional(),
  workflowName: z.string().min(1).optional(),
  workflowId: z.string().min(1).optional(),
  direction: n8nInteractionDirections.optional(),
  status: n8nInteractionStatuses.optional(),
  channel: z.string().min(1).optional(),
  contactId: z.string().min(1).optional(),
  conversationId: z.string().min(1).optional(),
  pipelineItemId: z.string().min(1).optional(),
  from: z.union([z.date(), z.string()]).optional(),
  to: z.union([z.date(), z.string()]).optional(),
  search: z.string().optional(),
  limit: z.number().int().min(1).max(100).optional().default(30),
  offset: z.number().int().min(0).optional().default(0),
})

export type ListN8nInteractionLogsInput = z.input<
  typeof listN8nInteractionLogsSchema
>

export const n8nEvaluationSummaryQuerySchema = z.object({
  workspaceId: z.string().min(1),
  userId: z.string().min(1).optional(),
  workflowName: z.string().min(1).optional(),
  workflowId: z.string().min(1).optional(),
  direction: n8nInteractionDirections.optional(),
  status: n8nInteractionStatuses.optional(),
  channel: z.string().min(1).optional(),
  from: z.union([z.date(), z.string()]).optional(),
  to: z.union([z.date(), z.string()]).optional(),
})

export type N8nEvaluationSummaryQueryInput = z.input<
  typeof n8nEvaluationSummaryQuerySchema
>

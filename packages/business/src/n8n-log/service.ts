import { n8nInteractionLogRepository } from "@chatbotx.io/database/repositories"
import { BaseService } from "../base.service"
import {
  type CreateN8nInteractionLogInput,
  createN8nInteractionLogSchema,
  type ListN8nInteractionLogsInput,
  listN8nInteractionLogsSchema,
  type N8nEvaluationSummaryQueryInput,
  n8nEvaluationSummaryQuerySchema,
} from "./schema"

const MAX_CONTENT_LENGTH = 4000

const truncateContent = (content?: string | null): string | null => {
  if (content === null || content === undefined) {
    return null
  }
  const trimmed = content.trim()
  if (!trimmed) {
    return null
  }
  return trimmed.length > MAX_CONTENT_LENGTH
    ? `${trimmed.slice(0, MAX_CONTENT_LENGTH)}...`
    : trimmed
}

const parseOptionalDate = (
  value?: Date | string | null,
  fallback?: Date,
): Date | undefined => {
  if (!value) {
    return fallback
  }
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) {
    return fallback
  }
  return date
}

class N8nInteractionLogService extends BaseService {
  async record(rawInput: CreateN8nInteractionLogInput) {
    const input = createN8nInteractionLogSchema.parse(rawInput)
    const metadata: Record<string, unknown> = input.metadata
      ? { ...input.metadata }
      : {}

    let resolvedUserId: string | null = null
    if (input.userId) {
      const isMember = await n8nInteractionLogRepository.isWorkspaceMember(
        input.workspaceId,
        input.userId,
      )
      if (isMember) {
        resolvedUserId = input.userId
      } else {
        metadata.unresolvedUserId = input.userId
      }
    }

    if (!resolvedUserId && input.userEmail) {
      resolvedUserId =
        await n8nInteractionLogRepository.findWorkspaceMemberUserByEmail(
          input.workspaceId,
          input.userEmail,
        )
      if (!resolvedUserId) {
        metadata.userEmail = input.userEmail
      }
    }

    return n8nInteractionLogRepository.insert({
      workspaceId: input.workspaceId,
      inboxId: input.inboxId ?? null,
      contactId: input.contactId ?? null,
      conversationId: input.conversationId ?? null,
      pipelineItemId: input.pipelineItemId ?? null,
      userId: resolvedUserId,
      senderType: input.senderType,
      direction: input.direction,
      channel: input.channel,
      workflowId: input.workflowId ?? null,
      workflowName: input.workflowName ?? null,
      executionId: input.executionId ?? null,
      action: input.action,
      content: truncateContent(input.content),
      status: input.status,
      errorMessage: input.errorMessage ?? null,
      latencyMs: input.latencyMs ?? null,
      occurredAt: parseOptionalDate(input.occurredAt, new Date()),
      metadata: Object.keys(metadata).length > 0 ? metadata : null,
    })
  }

  async recordBestEffort(rawInput: CreateN8nInteractionLogInput) {
    try {
      return await this.record(rawInput)
    } catch (error) {
      console.error("[n8nInteractionLogService] recordBestEffort failed", {
        workspaceId: rawInput.workspaceId,
        action: rawInput.action,
        error: error instanceof Error ? error.message : String(error),
      })
      return null
    }
  }

  async list(rawInput: ListN8nInteractionLogsInput) {
    const input = listN8nInteractionLogsSchema.parse(rawInput)
    return n8nInteractionLogRepository.list({
      workspaceId: input.workspaceId,
      userId: input.userId,
      workflowName: input.workflowName,
      workflowId: input.workflowId,
      direction: input.direction,
      status: input.status,
      channel: input.channel,
      contactId: input.contactId,
      conversationId: input.conversationId,
      pipelineItemId: input.pipelineItemId,
      from: parseOptionalDate(input.from),
      to: parseOptionalDate(input.to),
      search: input.search,
      limit: input.limit,
      offset: input.offset,
    })
  }

  async getEvaluationSummary(rawInput: N8nEvaluationSummaryQueryInput) {
    const input = n8nEvaluationSummaryQuerySchema.parse(rawInput)
    return n8nInteractionLogRepository.getEvaluationSummary({
      workspaceId: input.workspaceId,
      userId: input.userId,
      workflowName: input.workflowName,
      workflowId: input.workflowId,
      direction: input.direction,
      status: input.status,
      channel: input.channel,
      from: parseOptionalDate(input.from),
      to: parseOptionalDate(input.to),
    })
  }

  listDistinctWorkflows(workspaceId: string) {
    return n8nInteractionLogRepository.listDistinctWorkflows(workspaceId)
  }

  getUserSummary(userId: string) {
    return n8nInteractionLogRepository.getUserSummaryById(userId)
  }
}

export const n8nInteractionLogService = new N8nInteractionLogService()

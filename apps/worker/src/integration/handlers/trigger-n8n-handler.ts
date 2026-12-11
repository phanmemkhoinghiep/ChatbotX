import {
  contactCustomFieldService,
  contactService,
  externalRequestService,
  externalWebhookService,
  n8nInteractionLogService,
  tagService,
} from "@chatbotx.io/business"
import { contactSequenceService } from "@chatbotx.io/business/contact-sequence"
import type { TriggerN8nStepSchema } from "@chatbotx.io/flow-config"
import type { ExecuteStepProps } from "./flow"
import type { ExecuteStepResult } from "./step"

const extractResponseMetadata = (
  headers: Record<string, string>,
  responseBody: string,
) => {
  let bodyJson: Record<string, unknown> | null = null
  if (responseBody) {
    try {
      const parsed = JSON.parse(responseBody) as unknown
      if (parsed && typeof parsed === "object") {
        bodyJson = parsed as Record<string, unknown>
      }
    } catch {
      bodyJson = null
    }
  }
  const pick = (headerKey: string, bodyKey: string): string | null => {
    const h = headers[headerKey]?.trim()
    if (h) return h
    const b = bodyJson?.[bodyKey]
    return typeof b === "string" && b.trim() ? b.trim() : null
  }
  return {
    workflowId: pick("x-n8n-workflow-id", "workflowId"),
    workflowName: pick("x-n8n-workflow-name", "workflowName"),
    executionId: pick("x-n8n-execution-id", "executionId"),
  }
}

export async function handleTriggerN8nStep({
  conversation,
  step,
}: ExecuteStepProps<TriggerN8nStepSchema>): Promise<ExecuteStepResult> {
  const { workspaceId, contactId, assignedUserId } = conversation

  const registrations = await externalWebhookService.listByWorkspaceAndEvents({
    workspaceId,
    events: step.events,
  })
  if (registrations.length === 0) {
    return { status: "success", result: null }
  }

  const contact = await contactService.findByIdOrFail({
    workspaceId,
    id: contactId,
  })
  const customFields = await contactCustomFieldService.listWithDefinitions({
    contactId,
  })
  const tags = await tagService.listByContactId({ contactId })
  const sequences = await contactSequenceService.listByContactId({
    workspaceId,
    contactId,
  })

  for (const registration of registrations) {
    const payload = {
      event: registration.event,
      contact,
      custom_fields: customFields,
      tags: tags.map((tag) => ({ name: tag.name })),
      contact_sequences: sequences,
      ...(assignedUserId ? { assignedUserId } : {}),
    }

    const startedAt = Date.now()
    try {
      const result = await externalRequestService.execute(
        {
          method: "POST",
          url: registration.url,
          headers: [],
          body: {
            bodyType: "json",
            jsonBody: JSON.stringify(payload),
          },
        },
        { workspaceId, contactId },
      )

      const responseMeta = extractResponseMetadata(
        result.responseHeaders,
        result.responseBody,
      )
      const isError = result.statusCode >= 400
      const errorMessage = isError
        ? `Webhook for event "${registration.event}" failed with status ${result.statusCode}`
        : null

      await n8nInteractionLogService.recordBestEffort({
        workspaceId,
        contactId,
        conversationId: conversation.id,
        userId: assignedUserId ?? null,
        senderType: assignedUserId ? "user" : "bot",
        direction: "workflow",
        channel: "n8n_trigger",
        workflowId: responseMeta.workflowId,
        workflowName: responseMeta.workflowName ?? registration.event,
        executionId: responseMeta.executionId,
        action: "trigger_n8n_event",
        content: `[${registration.event}] ${contact.fullName ?? contact.email ?? contact.phoneNumber ?? contact.id}`,
        status: isError ? "failed" : "success",
        errorMessage,
        latencyMs: result.durationMs ?? Date.now() - startedAt,
        occurredAt: new Date(),
        metadata: {
          event: registration.event,
          url: registration.url,
          statusCode: result.statusCode,
        },
      })

      if (isError) {
        return {
          status: "error",
          errorMessage: errorMessage ?? "n8n webhook request failed",
          result: null,
        }
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "n8n webhook request failed"

      await n8nInteractionLogService.recordBestEffort({
        workspaceId,
        contactId,
        conversationId: conversation.id,
        userId: assignedUserId ?? null,
        senderType: assignedUserId ? "user" : "bot",
        direction: "workflow",
        channel: "n8n_trigger",
        workflowName: registration.event,
        action: "trigger_n8n_event",
        content: `[${registration.event}] ${contact.fullName ?? contact.email ?? contact.phoneNumber ?? contact.id}`,
        status: "failed",
        errorMessage: message.slice(0, 900),
        latencyMs: Date.now() - startedAt,
        occurredAt: new Date(),
        metadata: {
          event: registration.event,
          url: registration.url,
        },
      })

      return {
        status: "error",
        errorMessage: message,
        result: null,
      }
    }
  }

  return { status: "success", result: null }
}

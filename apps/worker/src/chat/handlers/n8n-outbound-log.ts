import { n8nInteractionLogService } from "@chatbotx.io/business"
import type {
  ContactInboxModel,
  ConversationModel,
} from "@chatbotx.io/database/types"
import type { OutgoingSendResult, SendFlowStepData } from "@chatbotx.io/sdk"

export type ApiOutboundSender = {
  type: "user" | "bot" | "system"
  userId: string | null
  name: string | null
  email: string | null
}

export async function resolveApiOutboundSender(args: {
  senderType?: string | null
  senderId?: string | null
}): Promise<ApiOutboundSender> {
  if (args.senderType === "user" && args.senderId) {
    const user = await n8nInteractionLogService.getUserSummary(args.senderId)
    return {
      type: "user",
      userId: args.senderId,
      name: user?.name ?? null,
      email: user?.email ?? null,
    }
  }

  return {
    type: args.senderType === "bot" ? "bot" : "system",
    userId: null,
    name: null,
    email: null,
  }
}

export function previewFlowStepContent(step: SendFlowStepData): string {
  switch (step.stepType) {
    case "sendText":
      return step.text
    case "sendQuickReply":
      return step.message
    case "sendImage":
    case "sendGif":
    case "sendVideo":
    case "sendAudio":
    case "sendFile":
      return `[${step.stepType}] ${step.url}`
    case "sendMultipleImages":
      return `[sendMultipleImages] (${step.images.length} images)`
    case "sendCarousel":
      return `[sendCarousel] (${step.cards.length} cards)`
    default:
      return `[${step.stepType}]`
  }
}

export async function recordApiOutboundLog(args: {
  conversation: ConversationModel
  contactInbox: ContactInboxModel
  sender: ApiOutboundSender
  action: string
  content: string | null
  latencyMs: number
  result?: OutgoingSendResult
  error?: unknown
  occurredAt: Date
  metadata?: Record<string, unknown>
}) {
  const delivery = args.result?.deliveryMetadata
  await n8nInteractionLogService.recordBestEffort({
    workspaceId: args.conversation.workspaceId,
    inboxId: args.contactInbox.inboxId,
    contactId: args.conversation.contactId,
    conversationId: args.conversation.id,
    userId: args.sender.userId,
    senderType: args.sender.type,
    direction: "outbound",
    channel: "api",
    workflowId: delivery?.workflowId ?? null,
    workflowName: delivery?.workflowName ?? null,
    executionId: delivery?.executionId ?? null,
    action: args.action,
    content: args.content,
    status: args.error ? "failed" : "success",
    errorMessage: args.error
      ? (args.error instanceof Error
          ? args.error.message
          : String(args.error)
        ).slice(0, 900)
      : null,
    latencyMs: delivery?.latencyMs ?? args.latencyMs,
    occurredAt: args.occurredAt,
    metadata: {
      ...args.metadata,
      senderName: args.sender.name,
      senderEmail: args.sender.email,
      contactSourceId: args.contactInbox.sourceId,
      callbackMessageId: args.result?.messageIds?.[0] ?? null,
    },
  })
}

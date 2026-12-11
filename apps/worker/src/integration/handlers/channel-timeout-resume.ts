import { automatedResponseService } from "@chatbotx.io/automated-response"
import { conversationService, workspaceService } from "@chatbotx.io/business"
import { smartDelayService } from "@chatbotx.io/business/smart-delay"
import {
  type FileType,
  fileTypes,
  smartDelayStatuses,
  smartDelayTypes,
} from "@chatbotx.io/database/partials"
import {
  createMessageRepository,
  inboxRepository,
} from "@chatbotx.io/database/repositories"
import type { ConversationModel } from "@chatbotx.io/database/types"
import { emit } from "@chatbotx.io/event-bus"
import { detectConversationAndContactInbox } from "../../lib/db"
import { logger } from "../../lib/logger"
import {
  enqueueDefaultReplyFlow,
  findRunnableDefaultReplyFlow,
} from "./automated-response/default-reply"
import { requeueClaimedRunOrLog } from "./smart-delay"

const DEFAULT_FALLBACK_AI_TIMEOUT_SECONDS = 45

function parseTriggerDate(
  rawCreatedAt: unknown,
  fallback: Date,
): Date {
  if (typeof rawCreatedAt === "string") {
    const parsed = new Date(rawCreatedAt)
    if (!Number.isNaN(parsed.getTime())) {
      return parsed
    }
  }
  return fallback
}

function parseAttachmentFileTypes(raw: unknown): FileType[] {
  if (!Array.isArray(raw)) {
    return []
  }
  return raw.flatMap((item) => {
    const parsed = fileTypes.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })
}

async function hasHumanReplySince(props: {
  conversation: ConversationModel
  since: Date
}): Promise<boolean> {
  const { conversation, since } = props
  if (
    conversation.awaitingHumanReplyClosedAt &&
    conversation.awaitingHumanReplyClosedAt.getTime() >= since.getTime()
  ) {
    return true
  }
  if (
    conversation.adminRepliedAt &&
    conversation.adminRepliedAt.getTime() >= since.getTime()
  ) {
    return true
  }

  const repo = await createMessageRepository()
  const recentOutgoing = await repo.findLastByConversation(conversation.id, {
    workspaceId: conversation.workspaceId,
    messageTypes: ["outgoing"],
    sinceTime: since,
    limit: 10,
  })
  return recentOutgoing.some(
    (msg) =>
      !msg.deletedAt &&
      !msg.sendError &&
      msg.senderType === "user" &&
      msg.createdAt.getTime() >= since.getTime(),
  )
}

async function hasAnyNonErrorReplySince(props: {
  conversation: ConversationModel
  since: Date
}): Promise<boolean> {
  const { conversation, since } = props
  if (
    conversation.awaitingHumanReplyClosedAt &&
    conversation.awaitingHumanReplyClosedAt.getTime() >= since.getTime()
  ) {
    return true
  }
  if (
    conversation.adminRepliedAt &&
    conversation.adminRepliedAt.getTime() >= since.getTime()
  ) {
    return true
  }

  const repo = await createMessageRepository()
  const recentOutgoing = await repo.findLastByConversation(conversation.id, {
    workspaceId: conversation.workspaceId,
    messageTypes: ["outgoing"],
    sinceTime: since,
    limit: 10,
  })
  return recentOutgoing.some(
    (msg) =>
      !msg.deletedAt &&
      !msg.sendError &&
      (msg.senderType === "user" ||
        msg.senderType === "bot" ||
        msg.senderType === "api") &&
      msg.createdAt.getTime() >= since.getTime(),
  )
}

/**
 * Fires when human agents do not reply within `humanReplyTimeoutSeconds`.
 * Enables the bot on the conversation and dispatches the AI Agent immediately
 * with the channel's configured AI timeout and deferred total-timeout fallback.
 */
export async function runHumanReplyTimeoutResume(data: {
  smartDelayId: string
}): Promise<void> {
  const row = await smartDelayService.findById({ id: data.smartDelayId })
  if (
    !row ||
    row.type !== smartDelayTypes.enum.humanReplyTimeout ||
    row.status !== smartDelayStatuses.enum.scheduled ||
    row.triggerAt.getTime() > Date.now()
  ) {
    return
  }

  const { conversation, contactInbox } =
    await detectConversationAndContactInbox({
      conversationId: row.conversationId,
      contactInboxId: row.contactInboxId,
    })

  const metadata = row.metadata ?? {}
  const triggerMessageId =
    typeof metadata.triggerMessageId === "string"
      ? metadata.triggerMessageId
      : row.stepId
  if (!triggerMessageId) {
    await smartDelayService.claimForRun({
      id: row.id,
      to: smartDelayStatuses.enum.canceled,
      observedTriggerAt: row.triggerAt,
    })
    return
  }

  const triggerAt = parseTriggerDate(
    metadata.triggerMessageCreatedAt,
    row.createdAt,
  )

  const humanReplied = await hasHumanReplySince({
    conversation,
    since: triggerAt,
  })
  if (humanReplied) {
    await smartDelayService.claimForRun({
      id: row.id,
      to: smartDelayStatuses.enum.canceled,
      observedTriggerAt: row.triggerAt,
    })
    await smartDelayService.cancelConversationTimeouts({
      workspaceId: conversation.workspaceId,
      conversationId: conversation.id,
      types: ["channelTotalTimeout"],
    })
    return
  }

  const claimed = await smartDelayService.claimForRun({
    id: row.id,
    to: smartDelayStatuses.enum.completed,
    observedTriggerAt: row.triggerAt,
  })
  if (!claimed) {
    return
  }

  try {
    if (!conversation.botEnabled) {
      await conversationService.updateBotEnabled({
        workspaceId: conversation.workspaceId,
        ids: [conversation.id],
        botEnabled: true,
        botResumeAt: null,
      })
    }

    const inboxConfig = await inboxRepository.findTimeoutConfigById({
      id: contactInbox.inboxId,
      workspaceId: conversation.workspaceId,
    })

    const aiTimeoutSeconds =
      inboxConfig?.aiTimeoutSeconds ?? DEFAULT_FALLBACK_AI_TIMEOUT_SECONDS
    const totalTimeoutSmartDelayId =
      typeof metadata.totalTimeoutSmartDelayId === "string"
        ? metadata.totalTimeoutSmartDelayId
        : undefined
    const timeoutDefaultReplyFlowId =
      inboxConfig?.timeoutDefaultReplyFlowId ??
      (typeof metadata.timeoutDefaultReplyFlowId === "string"
        ? metadata.timeoutDefaultReplyFlowId
        : undefined)

    await automatedResponseService.enqueue({
      conversationId: conversation.id,
      contactInboxId: contactInbox.id,
      messageId: triggerMessageId,
      messageText:
        typeof metadata.triggerMessageText === "string"
          ? metadata.triggerMessageText
          : undefined,
      attachmentFileTypes: parseAttachmentFileTypes(
        metadata.attachmentFileTypes,
      ),
      workspaceId: conversation.workspaceId,
      skipSmartDelay: true,
      aiTimeoutMs: aiTimeoutSeconds * 1000,
      deferDefaultReplyToTotalTimeout: true,
      totalTimeoutSmartDelayId,
      timeoutDefaultReplyFlowId: timeoutDefaultReplyFlowId ?? undefined,
    })
  } catch (error) {
    await requeueClaimedRunOrLog(
      row.id,
      "Failed to requeue human reply timeout handoff after error",
    )
    throw error
  }
}

/**
 * Fires when the channel's overall KPI deadline expires and neither a human
 * agent nor the AI Agent answered the contact's message. Sends the configured
 * default reply flow back to the originating channel.
 */
export async function runChannelTotalTimeoutResume(data: {
  smartDelayId: string
}): Promise<void> {
  const row = await smartDelayService.findById({ id: data.smartDelayId })
  if (
    !row ||
    row.type !== smartDelayTypes.enum.channelTotalTimeout ||
    row.status !== smartDelayStatuses.enum.scheduled ||
    row.triggerAt.getTime() > Date.now()
  ) {
    return
  }

  const { conversation, contactInbox } =
    await detectConversationAndContactInbox({
      conversationId: row.conversationId,
      contactInboxId: row.contactInboxId,
    })

  const metadata = row.metadata ?? {}
  const triggerMessageId =
    typeof metadata.triggerMessageId === "string"
      ? metadata.triggerMessageId
      : (row.stepId ?? undefined)
  const triggerAt = parseTriggerDate(
    metadata.triggerMessageCreatedAt,
    row.createdAt,
  )

  const alreadyReplied = await hasAnyNonErrorReplySince({
    conversation,
    since: triggerAt,
  })
  if (alreadyReplied) {
    await smartDelayService.claimForRun({
      id: row.id,
      to: smartDelayStatuses.enum.canceled,
      observedTriggerAt: row.triggerAt,
    })
    return
  }

  const claimed = await smartDelayService.claimForRun({
    id: row.id,
    to: smartDelayStatuses.enum.completed,
    observedTriggerAt: row.triggerAt,
  })
  if (!claimed) {
    return
  }

  try {
    const [inboxConfig, workspace] = await Promise.all([
      inboxRepository.findTimeoutConfigById({
        id: contactInbox.inboxId,
        workspaceId: conversation.workspaceId,
      }),
      workspaceService.findById({ id: conversation.workspaceId }),
    ])

    const candidateFlowId =
      inboxConfig?.timeoutDefaultReplyFlowId ??
      (typeof metadata.timeoutDefaultReplyFlowId === "string"
        ? metadata.timeoutDefaultReplyFlowId
        : null) ??
      (row.flowId !== "0" ? row.flowId : null) ??
      workspace.defaultReply

    const runnableFlow = await findRunnableDefaultReplyFlow({
      workspaceId: conversation.workspaceId,
      defaultReplyFlowId: candidateFlowId,
    })

    if (!runnableFlow) {
      logger.warn(
        {
          workspaceId: conversation.workspaceId,
          inboxId: contactInbox.inboxId,
          conversationId: conversation.id,
          candidateFlowId,
        },
        "[channel-timeout] channelTotalTimeout fired but no runnable default reply flow is configured",
      )
      return
    }

    await enqueueDefaultReplyFlow({
      flowId: runnableFlow.id,
      conversationId: conversation.id,
      contactInboxId: contactInbox.id,
      triggerMessageId,
      triggerMessageCreatedAt: triggerAt,
      trackingContext: triggerMessageId
        ? {
            aiProvider: "none",
            conversationId: conversation.id,
            messageId: triggerMessageId,
            responseType: "flow",
            startTime: row.createdAt.getTime(),
            triggerType: "bot_response_default_reply_flow_total_timeout",
            workspaceId: conversation.workspaceId,
          }
        : undefined,
    })

    if (triggerMessageId) {
      await emit("analytics:dashboard", {
        eventType: "message:bot_received",
        workspaceId: conversation.workspaceId,
        conversationId: conversation.id,
        channel: contactInbox.channel,
        inboxId: contactInbox.inboxId,
        messageId: triggerMessageId,
        occurredAt: new Date(),
        hasResponse: true,
        responseType: "flow",
        routeType: "fallback",
        result: "fallback",
        aiProvider: "none",
        metadata: {
          latency: Date.now() - row.createdAt.getTime(),
          fallbackReason: "channel_total_timeout",
          triggerContext: {
            triggerSource: "worker",
            triggerHandler: "runChannelTotalTimeoutResume",
            triggerType: "bot_response_default_reply_flow_total_timeout",
          },
        },
      })
    }
  } catch (error) {
    await requeueClaimedRunOrLog(
      row.id,
      "Failed to requeue channel total timeout default reply after error",
    )
    throw error
  }
}

import { scheduleConversationTimeout } from "@chatbotx.io/business/smart-delay"
import type { FileType } from "@chatbotx.io/database/partials"
import { inboxRepository } from "@chatbotx.io/database/repositories"
import { enqueueHandoffReentry } from "./enqueue-handoff-reentry"
import { enqueueMessage } from "./enqueue-message"
import { type KeywordMatchInput, matchesAnyKeywordRule } from "./keyword-match"
import { logger } from "./lib/logger"
import { automatedResponseService } from "./utils"

export type ChannelTimeoutDispatchResult =
  | { action: "wait_human_first"; totalTimeoutSmartDelayId: string }
  | { action: "enqueued"; enqueued: boolean }
  | { action: "handoff_reentry" }

type EnabledInboxTimeoutConfig = {
  humanReplyTimeoutSeconds: number
  aiTimeoutSeconds: number
  totalTimeoutSeconds: number
  preferHumanFirst: boolean
  timeoutDefaultReplyFlowId: string | null
}

async function resolveEnabledInboxTimeoutConfig(props: {
  inboxId: string
  workspaceId: string
}): Promise<EnabledInboxTimeoutConfig | null> {
  const row = await inboxRepository.findTimeoutConfigById({
    id: props.inboxId,
    workspaceId: props.workspaceId,
  })
  if (
    !row ||
    !row.timeoutConfigEnabled ||
    !row.humanReplyTimeoutSeconds ||
    !row.aiTimeoutSeconds ||
    !row.totalTimeoutSeconds
  ) {
    return null
  }
  return {
    humanReplyTimeoutSeconds: row.humanReplyTimeoutSeconds,
    aiTimeoutSeconds: row.aiTimeoutSeconds,
    totalTimeoutSeconds: row.totalTimeoutSeconds,
    preferHumanFirst: row.preferHumanFirst,
    timeoutDefaultReplyFlowId: row.timeoutDefaultReplyFlowId,
  }
}

/**
 * Routes an actionable inbound contact message through the channel's KPI
 * timeout configuration when enabled:
 * - Always arms/restarts `channelTotalTimeout`.
 * - If waiting for a human agent first (`preferHumanFirst` or bot paused),
 *   arms `humanReplyTimeout` instead of invoking AI immediately.
 * - Otherwise invokes AI with `aiTimeoutSeconds` and defers default-reply
 *   fallback until `channelTotalTimeout` expires.
 * - When timeout config is off for the inbox, preserves legacy behavior.
 */
export async function dispatchInboundWithChannelTimeouts(props: {
  workspaceId: string
  inboxId: string
  conversationId: string
  contactInboxId: string
  messageId: string
  messageCreatedAt: Date
  messageText?: string
  attachmentFileTypes?: readonly FileType[]
  isConversationActive: boolean
}): Promise<ChannelTimeoutDispatchResult> {
  let config: EnabledInboxTimeoutConfig | null = null
  try {
    config = await resolveEnabledInboxTimeoutConfig({
      inboxId: props.inboxId,
      workspaceId: props.workspaceId,
    })
  } catch (error) {
    logger.warn(
      { err: error, inboxId: props.inboxId, workspaceId: props.workspaceId },
      "Failed to load inbox timeout config; falling back to legacy dispatch",
    )
  }

  if (!config) {
    if (props.isConversationActive) {
      const enqueued = await enqueueMessage({
        conversationId: props.conversationId,
        contactInboxId: props.contactInboxId,
        messageId: props.messageId,
        messageText: props.messageText,
        attachmentFileTypes: props.attachmentFileTypes,
        workspaceId: props.workspaceId,
      })
      return { action: "enqueued", enqueued }
    }

    if (props.messageText) {
      await enqueueHandoffReentry({
        conversationId: props.conversationId,
        contactInboxId: props.contactInboxId,
        messageId: props.messageId,
        workspaceId: props.workspaceId,
      })
    }
    return { action: "handoff_reentry" }
  }

  const matchInput: KeywordMatchInput = {
    text: props.messageText || null,
    attachmentFileTypes: props.attachmentFileTypes ?? [],
  }
  const hasMatchInput =
    Boolean(matchInput.text) || matchInput.attachmentFileTypes.length > 0
  let matchesKeywordRule = false
  if (hasMatchInput) {
    try {
      const rules = (
        await automatedResponseService.getAll(props.workspaceId)
      ).filter((rule) => rule.type === "inbound")
      matchesKeywordRule = matchesAnyKeywordRule(matchInput, rules)
    } catch (error) {
      logger.warn(
        { err: error, workspaceId: props.workspaceId, messageId: props.messageId },
        "Failed to check inbound keyword rules during channel timeout dispatch",
      )
    }
  }

  // Media-only messages that match no keyword rule never produce an automated
  // response — do not arm channelTotalTimeout/humanReplyTimeout for them.
  if (!matchInput.text && !matchesKeywordRule) {
    return { action: "enqueued", enqueued: false }
  }

  const nowMs = Date.now()
  const baseMetadata = {
    triggerMessageId: props.messageId,
    triggerMessageCreatedAt: props.messageCreatedAt.toISOString(),
    ...(props.messageText ? { triggerMessageText: props.messageText } : {}),
    ...(props.attachmentFileTypes?.length
      ? { attachmentFileTypes: [...props.attachmentFileTypes] }
      : {}),
    inboxId: props.inboxId,
    timeoutDefaultReplyFlowId: config.timeoutDefaultReplyFlowId,
  }

  const totalRow = await scheduleConversationTimeout({
    type: "channelTotalTimeout",
    triggerAt: new Date(nowMs + config.totalTimeoutSeconds * 1000),
    workspaceId: props.workspaceId,
    conversationId: props.conversationId,
    contactInboxId: props.contactInboxId,
    flowId: config.timeoutDefaultReplyFlowId,
    triggerMessageId: props.messageId,
    metadata: baseMetadata,
  })

  // Active inbound keyword rules (including emergency 115 alerts) bypass the
  // human wait timer when the bot is active so critical guidance is immediate.
  const shouldWaitForHuman =
    (config.preferHumanFirst && !matchesKeywordRule) ||
    !props.isConversationActive

  if (shouldWaitForHuman) {
    await scheduleConversationTimeout({
      type: "humanReplyTimeout",
      triggerAt: new Date(nowMs + config.humanReplyTimeoutSeconds * 1000),
      workspaceId: props.workspaceId,
      conversationId: props.conversationId,
      contactInboxId: props.contactInboxId,
      flowId: config.timeoutDefaultReplyFlowId,
      triggerMessageId: props.messageId,
      metadata: {
        ...baseMetadata,
        totalTimeoutSmartDelayId: totalRow.id,
      },
    })
    return {
      action: "wait_human_first",
      totalTimeoutSmartDelayId: totalRow.id,
    }
  }

  const enqueued = await enqueueMessage({
    conversationId: props.conversationId,
    contactInboxId: props.contactInboxId,
    messageId: props.messageId,
    messageText: props.messageText,
    attachmentFileTypes: props.attachmentFileTypes,
    workspaceId: props.workspaceId,
    aiTimeoutMs: config.aiTimeoutSeconds * 1000,
    deferDefaultReplyToTotalTimeout: true,
    totalTimeoutSmartDelayId: totalRow.id,
    timeoutDefaultReplyFlowId: config.timeoutDefaultReplyFlowId ?? undefined,
    ...(matchesKeywordRule ? { skipSmartDelay: true } : {}),
  })
  return { action: "enqueued", enqueued }
}

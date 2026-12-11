import { buildJobId, ENQUEUE_DELAY_MS } from "@chatbotx.io/flow-config"
import { createId } from "@chatbotx.io/utils"
import { IntegrationJobAction, integrationQueue } from "@chatbotx.io/worker-config"
import { logger } from "../logger"
import {
  type ConversationTimeoutType,
  type SmartDelayRow,
  smartDelayService,
} from "./service"

export type ConversationTimeoutMetadata = {
  triggerMessageId: string
  triggerMessageCreatedAt: string
  triggerMessageText?: string
  attachmentFileTypes?: string[]
  inboxId: string
  totalTimeoutSmartDelayId?: string
  timeoutDefaultReplyFlowId?: string | null
}

/**
 * Persists and schedules (or re-arms) a conversation-level timeout row on
 * `ContactOnSmartDelay`. If the trigger deadline is further out than
 * `ENQUEUE_DELAY_MS`, it stays `pending` for `scanSmartDelay` to enqueue.
 */
export async function scheduleConversationTimeout(props: {
  type: ConversationTimeoutType
  triggerAt: Date
  workspaceId: string
  conversationId: string
  contactInboxId: string
  flowId?: string | null
  triggerMessageId: string
  metadata: ConversationTimeoutMetadata
}): Promise<SmartDelayRow> {
  const row = await smartDelayService.upsertConversationTimeout({
    type: props.type,
    data: {
      id: createId(),
      workspaceId: props.workspaceId,
      flowId: props.flowId ?? "0",
      flowVersionId: null,
      contactInboxId: props.contactInboxId,
      appointmentId: null,
      conversationId: props.conversationId,
      nodeId: props.type,
      stepId: props.triggerMessageId,
      metadata: props.metadata,
      type: props.type,
      createdAt: new Date(),
      triggerAt: props.triggerAt,
      status: "pending",
    },
  })

  const diffMs = row.triggerAt.getTime() - Date.now()
  if (diffMs > ENQUEUE_DELAY_MS) {
    return row
  }

  const jobAction =
    props.type === "humanReplyTimeout"
      ? IntegrationJobAction.resumeHumanReplyTimeout
      : IntegrationJobAction.resumeChannelTotalTimeout

  try {
    const claimed = await smartDelayService.claimPendingForSchedule({
      id: row.id,
      observedTriggerAt: row.triggerAt,
    })
    if (!claimed) {
      // A newer message re-armed this row or a human/AI reply canceled it.
      return row
    }
    await integrationQueue.add(
      jobAction,
      {
        type: jobAction,
        data: { smartDelayId: row.id },
      },
      {
        delay: Math.max(0, diffMs),
        jobId: buildJobId(row.id, row.triggerAt),
      },
    )
  } catch (error) {
    try {
      await smartDelayService.resetToPending({ ids: [row.id] })
    } catch (resetError) {
      logger.warn(
        { err: resetError, smartDelayId: row.id, type: props.type },
        "Failed to reset conversation timeout to pending after enqueue failure",
      )
    }
    logger.warn(
      { err: error, smartDelayId: row.id, type: props.type },
      "Failed to immediately enqueue conversation timeout; scanner will pick it up",
    )
  }

  return row
}

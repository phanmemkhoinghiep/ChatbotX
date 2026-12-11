import { type StepType, stepTypes } from "@chatbotx.io/flow-config"
import {
  contentTypes,
  type MessageHandlers,
  type ReceivedMessageResult,
  type SendFlowStepData,
} from "@chatbotx.io/sdk"
import { z } from "zod"
import { postSignedEnvelope } from "../../lib/delivery"
import type { ApiAuthValue } from "../../schema"

const messageStatusPayloadSchema = z.object({
  messageSourceId: z.string().min(1),
  status: z.string(),
})

const buildDeliveryMetadata = (
  response: {
    workflowId?: string
    workflowName?: string
    executionId?: string
    latencyMs?: number
  } | null,
) => {
  if (!response) return undefined
  const meta = {
    ...(response.workflowId ? { workflowId: response.workflowId } : {}),
    ...(response.workflowName ? { workflowName: response.workflowName } : {}),
    ...(response.executionId ? { executionId: response.executionId } : {}),
    ...(response.latencyMs !== undefined
      ? { latencyMs: response.latencyMs }
      : {}),
  }
  return Object.keys(meta).length > 0 ? meta : undefined
}

export const sendMessage: MessageHandlers<ApiAuthValue>["sendMessage"] = async (
  props,
) => {
  const {
    ctx,
    data: { contact, message, quickReplies, sender },
  } = props

  if (!ctx.auth.callbackUrl) {
    // Inbound-only channels (no callback URL configured) are valid, not an error.
    return { messageIds: [], sentCount: 0 }
  }

  const response = await postSignedEnvelope({
    callbackUrl: ctx.auth.callbackUrl,
    signingSecret: ctx.auth.signingSecret,
    deliveryId: message.id,
    envelope: {
      event: "message_created",
      timestamp: new Date().toISOString(),
      contact: { id: contact.id, sourceId: contact.sourceId },
      conversation: { id: message.conversationId },
      ...(sender ? { sender } : {}),
      message: {
        id: message.id,
        text: message.text,
        messageType: message.messageType,
        contentType: message.contentType,
        attachments: message.attachments,
        contentAttributes: message.contentAttributes,
        quickReplies,
      },
    },
  })

  const deliveryMetadata = buildDeliveryMetadata(response)
  return {
    messageIds: response?.messageId ? [response.messageId] : [],
    sentCount: 1,
    ...(deliveryMetadata ? { deliveryMetadata } : {}),
  }
}

/**
 * Maps each supported flow step to the API envelope shape. Unsupported steps
 * reject so channel delivery cannot record a false success.
 */
export const sendFlowStep: MessageHandlers<ApiAuthValue>["sendFlowStep"] =
  async (props) => {
    const {
      ctx,
      data: { contact, step, quickReplies, sender, flowId },
    } = props

    const { text, contentAttributes } = mapFlowStepToEnvelope(step)

    if (!ctx.auth.callbackUrl) {
      return { messageIds: [], sentCount: 0 }
    }

    const response = await postSignedEnvelope({
      callbackUrl: ctx.auth.callbackUrl,
      signingSecret: ctx.auth.signingSecret,
      envelope: {
        event: "message_created",
        timestamp: new Date().toISOString(),
        contact: { id: contact.id, sourceId: contact.sourceId },
        ...(sender ? { sender } : {}),
        ...(flowId ? { flowId } : {}),
        message: {
          text,
          messageType: "outgoing",
          contentType: contentTypes.enum.text,
          contentAttributes,
          quickReplies,
        },
      },
    })

    const deliveryMetadata = buildDeliveryMetadata(response)
    return {
      messageIds: response?.messageId ? [response.messageId] : [],
      sentCount: 1,
      ...(deliveryMetadata ? { deliveryMetadata } : {}),
    }
  }

const fileTypeForStep = (
  stepType: SendFlowStepData["stepType"],
): "image" | "audio" | "video" | "file" => {
  switch (stepType) {
    case stepTypes.enum.sendImage:
    case stepTypes.enum.sendGif:
      return "image"
    case stepTypes.enum.sendAudio:
      return "audio"
    case stepTypes.enum.sendVideo:
      return "video"
    default:
      return "file"
  }
}

export const handledFlowStepTypes = [
  stepTypes.enum.sendText,
  stepTypes.enum.sendImage,
  stepTypes.enum.sendMultipleImages,
  stepTypes.enum.sendCarousel,
  stepTypes.enum.sendVideo,
  stepTypes.enum.sendGif,
  stepTypes.enum.sendAudio,
  stepTypes.enum.sendFile,
  stepTypes.enum.sendQuickReply,
] as const satisfies readonly StepType[]

const mapFlowStepToEnvelope = (
  step: SendFlowStepData,
): { text: string | null; contentAttributes?: Record<string, unknown> } => {
  switch (step.stepType) {
    case stepTypes.enum.sendText:
      return { text: step.text }
    case stepTypes.enum.sendImage:
    case stepTypes.enum.sendGif:
    case stepTypes.enum.sendVideo:
    case stepTypes.enum.sendAudio:
    case stepTypes.enum.sendFile:
      return {
        text: null,
        contentAttributes: {
          attachments: [
            { url: step.url, fileType: fileTypeForStep(step.stepType) },
          ],
        },
      }
    case stepTypes.enum.sendMultipleImages:
      return {
        text: null,
        contentAttributes: {
          attachments: step.images.map((image) => ({
            url: image.url,
            fileType: "image" as const,
          })),
        },
      }
    case stepTypes.enum.sendQuickReply:
      return { text: step.message }
    case stepTypes.enum.sendCarousel:
      return {
        text: null,
        contentAttributes: {
          type: "template",
          payload: {
            templateType: "carousel",
            cards: step.cards.map((card) => ({
              id: card.id,
              title: card.title,
              subtitle: card.subtitle,
              imageUrl: card.image?.url,
              buttons: card.buttons,
            })),
          },
        },
      }
    default:
      throw new Error(`Unsupported API flow step: ${step.stepType}`)
  }
}

export const handleMessageStatus: NonNullable<
  MessageHandlers<ApiAuthValue>["handleMessageStatus"]
> = ({ data }): Promise<ReceivedMessageResult | null> => {
  const validated = messageStatusPayloadSchema.parse(data.payload)

  return Promise.resolve({
    message: {
      sourceId: validated.messageSourceId,
      messageType: "outgoing",
      contentType: contentTypes.enum.text,
      contentAttributes: { deliveryStatus: validated.status },
    },
    contact: { sourceId: "" },
    postbackAction: null,
    quickReplyAction: null,
    ref: null,
  })
}

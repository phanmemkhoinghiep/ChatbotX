import { assertApiCallbackUrl } from "@chatbotx.io/business"
import ky from "ky"
import { signApiPayload } from "./signature"

const DELIVERY_TIMEOUT_MS = 30_000

export type DeliveryResponse = {
  messageId?: string
  workflowId?: string
  workflowName?: string
  executionId?: string
  latencyMs?: number
}

const pickNonEmptyString = (value: unknown): string | undefined => {
  if (typeof value !== "string") {
    return undefined
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

/**
 * Sign and POST an outbound envelope to the customer's callback URL.
 * `assertApiCallbackUrl` runs at send time (not just save time) because DNS can
 * be re-pointed after the callback URL was saved (or point to an allowlisted
 * internal n8n container).
 */
export const postSignedEnvelope = async (args: {
  callbackUrl: string
  signingSecret: string
  envelope: unknown
  deliveryId?: string
}): Promise<DeliveryResponse | null> => {
  await assertApiCallbackUrl(args.callbackUrl, "API channel callback URL")

  const rawBody = JSON.stringify(args.envelope)
  const timestamp = Math.floor(Date.now() / 1000).toString()
  const signature = await signApiPayload(args.signingSecret, timestamp, rawBody)

  const startedAt = Date.now()
  const response = await ky.post(args.callbackUrl, {
    body: rawBody,
    headers: {
      "Content-Type": "application/json",
      "X-ChatbotX-Signature": `sha256=${signature}`,
      "X-ChatbotX-Timestamp": timestamp,
      "X-ChatbotX-Delivery": args.deliveryId ?? crypto.randomUUID(),
    },
    // Prevent 3xx redirects from bypassing assertApiCallbackUrl SSRF checks.
    redirect: "error",
    timeout: DELIVERY_TIMEOUT_MS,
  })
  const latencyMs = Date.now() - startedAt

  const headerWorkflowId = pickNonEmptyString(
    response.headers.get("x-n8n-workflow-id"),
  )
  const headerWorkflowName = pickNonEmptyString(
    response.headers.get("x-n8n-workflow-name"),
  )
  const headerExecutionId = pickNonEmptyString(
    response.headers.get("x-n8n-execution-id"),
  )

  let parsedBody: Record<string, unknown> | null = null
  const text = await response.text()
  if (text) {
    try {
      const candidate = JSON.parse(text) as unknown
      if (candidate && typeof candidate === "object") {
        parsedBody = candidate as Record<string, unknown>
      }
    } catch {
      parsedBody = null
    }
  }

  return {
    messageId: pickNonEmptyString(parsedBody?.messageId),
    workflowId: headerWorkflowId ?? pickNonEmptyString(parsedBody?.workflowId),
    workflowName:
      headerWorkflowName ?? pickNonEmptyString(parsedBody?.workflowName),
    executionId:
      headerExecutionId ?? pickNonEmptyString(parsedBody?.executionId),
    latencyMs,
  }
}

import { z } from "zod"

export const INBOX_HUMAN_TIMEOUT_MIN_SECONDS = 5
export const INBOX_HUMAN_TIMEOUT_MAX_SECONDS = 86_400
export const INBOX_AI_TIMEOUT_MIN_SECONDS = 5
export const INBOX_AI_TIMEOUT_MAX_SECONDS = 600
export const INBOX_TOTAL_TIMEOUT_MAX_SECONDS =
  INBOX_HUMAN_TIMEOUT_MAX_SECONDS + INBOX_AI_TIMEOUT_MAX_SECONDS

export const DEFAULT_HUMAN_REPLY_TIMEOUT_SECONDS = 90
export const DEFAULT_AI_TIMEOUT_SECONDS = 45
export const DEFAULT_TOTAL_TIMEOUT_SECONDS =
  DEFAULT_HUMAN_REPLY_TIMEOUT_SECONDS + DEFAULT_AI_TIMEOUT_SECONDS

/** Computes the minimum allowed overall KPI timeout (`human + ai`). */
export function computeMinimumTotalTimeoutSeconds(
  humanReplyTimeoutSeconds: number,
  aiTimeoutSeconds: number,
): number {
  return humanReplyTimeoutSeconds + aiTimeoutSeconds
}

export const inboxTimeoutConfigInputSchema = z
  .object({
    timeoutConfigEnabled: z.boolean(),
    preferHumanFirst: z.boolean().default(true),
    humanReplyTimeoutSeconds: z
      .number()
      .int()
      .min(INBOX_HUMAN_TIMEOUT_MIN_SECONDS)
      .max(INBOX_HUMAN_TIMEOUT_MAX_SECONDS)
      .nullable(),
    aiTimeoutSeconds: z
      .number()
      .int()
      .min(INBOX_AI_TIMEOUT_MIN_SECONDS)
      .max(INBOX_AI_TIMEOUT_MAX_SECONDS)
      .nullable(),
    totalTimeoutSeconds: z
      .number()
      .int()
      .min(INBOX_HUMAN_TIMEOUT_MIN_SECONDS + INBOX_AI_TIMEOUT_MIN_SECONDS)
      .max(INBOX_TOTAL_TIMEOUT_MAX_SECONDS)
      .nullable(),
    timeoutDefaultReplyFlowId: z.string().min(1).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const hasAnyValue =
      data.humanReplyTimeoutSeconds !== null ||
      data.aiTimeoutSeconds !== null ||
      data.totalTimeoutSeconds !== null

    if (data.timeoutConfigEnabled || hasAnyValue) {
      if (data.humanReplyTimeoutSeconds === null) {
        ctx.addIssue({
          code: "custom",
          path: ["humanReplyTimeoutSeconds"],
          message: "Human agent timeout is required",
        })
      }
      if (data.aiTimeoutSeconds === null) {
        ctx.addIssue({
          code: "custom",
          path: ["aiTimeoutSeconds"],
          message: "AI Agent timeout is required",
        })
      }
      if (data.totalTimeoutSeconds === null) {
        ctx.addIssue({
          code: "custom",
          path: ["totalTimeoutSeconds"],
          message: "Total KPI timeout is required",
        })
      }
    }

    if (
      data.humanReplyTimeoutSeconds !== null &&
      data.aiTimeoutSeconds !== null &&
      data.totalTimeoutSeconds !== null
    ) {
      const minimumTotal = computeMinimumTotalTimeoutSeconds(
        data.humanReplyTimeoutSeconds,
        data.aiTimeoutSeconds,
      )
      if (data.totalTimeoutSeconds < minimumTotal) {
        ctx.addIssue({
          code: "custom",
          path: ["totalTimeoutSeconds"],
          message: `Total KPI timeout (${data.totalTimeoutSeconds}s) cannot be less than Human (${data.humanReplyTimeoutSeconds}s) + AI (${data.aiTimeoutSeconds}s) = ${minimumTotal}s`,
        })
      }
    }
  })

export type InboxTimeoutConfigInput = z.infer<
  typeof inboxTimeoutConfigInputSchema
>

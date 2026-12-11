import { z } from "zod"

export const n8nInteractionDirections = z.enum([
  "inbound",
  "outbound",
  "workflow",
])
export type N8nInteractionDirection = z.infer<typeof n8nInteractionDirections>

export const n8nInteractionSenderTypes = z.enum([
  "user",
  "bot",
  "api",
  "contact",
  "system",
])
export type N8nInteractionSenderType = z.infer<
  typeof n8nInteractionSenderTypes
>

export const n8nInteractionStatuses = z.enum(["success", "failed", "pending"])
export type N8nInteractionStatus = z.infer<typeof n8nInteractionStatuses>

export const n8nInteractionMetadataSchema = z.record(z.string(), z.unknown())
export type N8nInteractionMetadata = z.infer<
  typeof n8nInteractionMetadataSchema
>

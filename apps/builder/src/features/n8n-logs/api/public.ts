import {
  createN8nInteractionLogSchema,
  n8nInteractionLogService,
} from "@chatbotx.io/business/n8n-log"
import {
  n8nInteractionDirections,
  n8nInteractionStatuses,
} from "@chatbotx.io/database/partials"
import { z } from "zod"
import { mcpSpec } from "@/lib/orpc/mcp-annotations"
import {
  possibleErrorsOnCreatingResource,
  possibleErrorsOnListingResource,
} from "@/lib/orpc/orpc-error-helper"
import { withPublicPaging } from "@/lib/public-api/list"
import { workspaceTokenAuthAPIForScope } from "@/orpc"

const workspaceTokenAuthAPI = workspaceTokenAuthAPIForScope("analytics")

const n8nLogOutputSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  inboxId: z.string().nullable(),
  inboxName: z.string().nullable().optional(),
  contactId: z.string().nullable(),
  contactName: z.string().nullable().optional(),
  contactEmail: z.string().nullable().optional(),
  contactPhone: z.string().nullable().optional(),
  conversationId: z.string().nullable(),
  pipelineItemId: z.string().nullable(),
  userId: z.string().nullable(),
  userName: z.string().nullable().optional(),
  userEmail: z.string().nullable().optional(),
  senderType: z.string(),
  direction: n8nInteractionDirections,
  channel: z.string(),
  workflowId: z.string().nullable(),
  workflowName: z.string().nullable(),
  executionId: z.string().nullable(),
  action: z.string(),
  content: z.string().nullable(),
  status: n8nInteractionStatuses,
  errorMessage: z.string().nullable(),
  latencyMs: z.number().nullable(),
  occurredAt: z.date(),
  createdAt: z.date(),
  metadata: z.record(z.string(), z.unknown()).nullable(),
})

const createLogRequestSchema = createN8nInteractionLogSchema.omit({
  workspaceId: true,
})

const listLogsFilterSchema = z.object({
  userId: z.string().min(1).optional(),
  workflowName: z.string().min(1).optional(),
  workflowId: z.string().min(1).optional(),
  direction: n8nInteractionDirections.optional(),
  status: n8nInteractionStatuses.optional(),
  channel: z.string().min(1).optional(),
  contactId: z.string().min(1).optional(),
  conversationId: z.string().min(1).optional(),
  pipelineItemId: z.string().min(1).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  search: z.string().optional(),
})

const summaryFilterSchema = z.object({
  userId: z.string().min(1).optional(),
  workflowName: z.string().min(1).optional(),
  workflowId: z.string().min(1).optional(),
  direction: n8nInteractionDirections.optional(),
  status: n8nInteractionStatuses.optional(),
  channel: z.string().min(1).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
})

const pickHeader = (headers: Headers, name: string): string | undefined => {
  const value = headers.get(name)?.trim()
  return value && value.length > 0 ? value : undefined
}

export const n8nLogsPublicRouter = {
  create: workspaceTokenAuthAPI
    .route({
      method: "POST",
      path: "/v1/n8n-logs",
      summary: "Record an n8n interaction log",
      description:
        "Records an inbound, outbound, or workflow interaction with n8n in ChatbotX (attributed to userId / userEmail, workflowId / workflowName, timestamp, content, and optional contact / conversation / pipeline item) for closed-loop staff evaluation and reporting.",
      tags: ["n8n Tracking"],
      successStatus: 201,
      spec: mcpSpec({
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
        readOnlyHint: false,
        visibility: "default",
      }),
    })
    .input(createLogRequestSchema)
    .output(
      z.object({
        log: n8nLogOutputSchema,
      }),
    )
    .errors(possibleErrorsOnCreatingResource)
    .handler(async ({ context, input }) => {
      const log = await n8nInteractionLogService.record({
        ...input,
        workspaceId: context.workspace.id,
        userId:
          input.userId ?? pickHeader(context.headers, "x-chatbotx-agent-id"),
        userEmail:
          input.userEmail ??
          pickHeader(context.headers, "x-chatbotx-agent-email"),
        workflowId:
          input.workflowId ??
          pickHeader(context.headers, "x-n8n-workflow-id"),
        workflowName:
          input.workflowName ??
          pickHeader(context.headers, "x-n8n-workflow-name"),
        executionId:
          input.executionId ??
          pickHeader(context.headers, "x-n8n-execution-id"),
      })

      return { log }
    }),

  list: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/n8n-logs",
      summary: "List n8n interaction logs",
      description:
        "Returns paginated n8n interaction logs with resolved agent, contact, and inbox details ordered newest first.",
      tags: ["n8n Tracking"],
      spec: mcpSpec({
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        readOnlyHint: true,
        visibility: "default",
      }),
    })
    .input(withPublicPaging(listLogsFilterSchema))
    .output(
      z.object({
        items: z.array(n8nLogOutputSchema),
        total: z.number(),
        page: z.number(),
        perPage: z.number(),
      }),
    )
    .errors(possibleErrorsOnListingResource)
    .handler(async ({ context, input }) => {
      const { page, perPage, ...filters } = input
      const result = await n8nInteractionLogService.list({
        ...filters,
        workspaceId: context.workspace.id,
        limit: perPage,
        offset: (page - 1) * perPage,
      })

      return {
        items: result.items,
        total: result.total,
        page,
        perPage,
      }
    }),

  summary: workspaceTokenAuthAPI
    .route({
      method: "GET",
      path: "/v1/n8n-logs/summary",
      summary: "Get staff evaluation & workflow summary for n8n interactions",
      description:
        "Aggregates closed-loop n8n interaction counts, Inbox replies, response speed/SLA, and Pipeline CRM outcomes per workspace member alongside per-workflow metrics.",
      tags: ["n8n Tracking"],
      spec: mcpSpec({
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        readOnlyHint: true,
        visibility: "default",
      }),
    })
    .input(summaryFilterSchema)
    .output(
      z.object({
        totals: z.object({
          totalInteractions: z.number(),
          inboundCount: z.number(),
          outboundCount: z.number(),
          workflowCount: z.number(),
          successCount: z.number(),
          failedCount: z.number(),
          attributedToAgentCount: z.number(),
          avgLatencyMs: z.number().nullable(),
        }),
        agents: z.array(
          z.object({
            userId: z.string(),
            userName: z.string().nullable(),
            userEmail: z.string(),
            role: z.string(),
            n8nTotalInteractions: z.number(),
            n8nInboundCount: z.number(),
            n8nOutboundCount: z.number(),
            n8nWorkflowCount: z.number(),
            n8nSuccessCount: z.number(),
            n8nFailedCount: z.number(),
            n8nAvgLatencyMs: z.number().nullable(),
            n8nDistinctWorkflowsCount: z.number(),
            lastN8nActivityAt: z.date().nullable(),
            humanMessagesSent: z.number(),
            apiChannelReplies: z.number(),
            responseCount: z.number(),
            avgResponseSeconds: z.number().nullable(),
            slaMetCount: z.number(),
            pipelineActionsCount: z.number(),
            pipelineWonCount: z.number(),
          }),
        ),
        workflows: z.array(
          z.object({
            workflowId: z.string().nullable(),
            workflowName: z.string().nullable(),
            totalCount: z.number(),
            inboundCount: z.number(),
            outboundCount: z.number(),
            workflowCount: z.number(),
            successCount: z.number(),
            failedCount: z.number(),
            avgLatencyMs: z.number().nullable(),
            distinctUsersCount: z.number(),
            lastOccurredAt: z.date().nullable(),
          }),
        ),
      }),
    )
    .errors(possibleErrorsOnListingResource)
    .handler(async ({ context, input }) => {
      return n8nInteractionLogService.getEvaluationSummary({
        ...input,
        workspaceId: context.workspace.id,
      })
    }),
}

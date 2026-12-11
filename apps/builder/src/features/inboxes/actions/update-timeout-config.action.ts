"use server"

import { inboxService } from "@chatbotx.io/business"
import { ChatbotXException } from "@chatbotx.io/business/errors"
import { inboxTimeoutConfigInputSchema } from "@chatbotx.io/database/partials"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { hasWorkspacePermission } from "@/lib/auth/permission-routes"
import { getCurrentUserAndTargetWorkspace } from "@/lib/auth/utils"
import { workspaceActionClient } from "@/lib/safe-action"

export const updateTimeoutConfigAction = workspaceActionClient
  .bindArgsSchemas([zodBigintAsString(), zodBigintAsString()])
  .inputSchema(inboxTimeoutConfigInputSchema)
  .action(async ({ bindArgsParsedInputs, parsedInput }) => {
    const [workspaceId, id] = bindArgsParsedInputs
    const current = await getCurrentUserAndTargetWorkspace(workspaceId)
    if (
      !(
        current &&
        hasWorkspacePermission(
          current.targetWorkspaceMember.permissions,
          "superAdmin",
        )
      )
    ) {
      throw new ChatbotXException(
        "Only workspace super admins can update channel KPI timeout settings",
      )
    }
    const inbox = await inboxService.updateTimeoutConfig({
      workspaceId,
      id,
      data: parsedInput,
    })
    return {
      timeoutConfigEnabled: inbox.timeoutConfigEnabled,
      preferHumanFirst: inbox.preferHumanFirst,
      humanReplyTimeoutSeconds: inbox.humanReplyTimeoutSeconds,
      aiTimeoutSeconds: inbox.aiTimeoutSeconds,
      totalTimeoutSeconds: inbox.totalTimeoutSeconds,
      timeoutDefaultReplyFlowId: inbox.timeoutDefaultReplyFlowId,
    }
  })

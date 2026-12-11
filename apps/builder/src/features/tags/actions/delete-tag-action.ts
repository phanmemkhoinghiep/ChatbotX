"use server"
import { tagService } from "@chatbotx.io/business"
import { ChatbotXException } from "@chatbotx.io/business/errors"
import {
  bulkUpdateIdsRequest,
  workspaceIdrequestParams,
} from "@/features/common/schema"
import { hasWorkspacePermission } from "@/lib/auth/permission-routes"
import { getCurrentUserAndTargetWorkspace } from "@/lib/auth/utils"
import { workspaceActionClient } from "@/lib/safe-action"
export const deleteTagAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(bulkUpdateIdsRequest)
  .action(async ({ bindArgsParsedInputs: [workspaceId], parsedInput }) => {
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
        "Only workspace super admins can delete tags",
      )
    }
    return await tagService.softDelete({ workspaceId, ids: parsedInput.ids })
  })

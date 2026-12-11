"use server"
import { tagService } from "@chatbotx.io/business"
import { ChatbotXException } from "@chatbotx.io/business/errors"
import { returnValidationErrors } from "next-safe-action"
import { workspaceIdAndIdRequestParams } from "@/features/common/schema"
import { hasWorkspacePermission } from "@/lib/auth/permission-routes"
import { getCurrentUserAndTargetWorkspace } from "@/lib/auth/utils"
import { workspaceActionClient } from "@/lib/safe-action"
import { updateTagSchema } from "../schema/action"
export const updateTagAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdAndIdRequestParams)
  .inputSchema(updateTagSchema)
  .action(async ({ bindArgsParsedInputs: [workspaceId, id], parsedInput }) => {
    const current = await getCurrentUserAndTargetWorkspace(workspaceId)
    if (
      !(
        current &&
        hasWorkspacePermission(
          current.targetWorkspaceMember.permissions,
          "contacts",
        )
      )
    ) {
      throw new ChatbotXException("You do not have permission to update tags")
    }
    try {
      return await tagService.update({ workspaceId, id }, parsedInput)
    } catch (error) {
      if (error instanceof ChatbotXException && error.code === "validation") {
        returnValidationErrors(updateTagSchema, {
          name: { _errors: [error.message] },
        })
      }
      throw error
    }
  })

"use server"

import {
  isAdminEmail,
  workspaceAllowedEmailService,
} from "@chatbotx.io/business"
import { ChatbotXException } from "@chatbotx.io/business/errors"
import { zodBigintAsString } from "@chatbotx.io/utils"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { workspaceIdrequestParams } from "@/features/common/schema"
import { hasWorkspacePermission } from "@/lib/auth/permission-routes"
import { getCurrentUserAndTargetWorkspace } from "@/lib/auth/utils"
import { workspaceActionClient } from "@/lib/safe-action"

async function assertSuperAdmin(workspaceId: string) {
  const current = await getCurrentUserAndTargetWorkspace(workspaceId)
  if (!current) {
    throw new ChatbotXException("Unauthorized", "unauthorized", 401)
  }
  if (
    !isAdminEmail(current.user.email) &&
    !hasWorkspacePermission(
      current.targetWorkspaceMember.permissions,
      "superAdmin",
    )
  ) {
    throw new ChatbotXException(
      "Only workspace super admins can manage the email whitelist",
      "forbidden",
      403,
    )
  }
  return current
}

export const addWorkspaceAllowedEmailAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(
    z.object({
      email: z.string().trim().email("Email không hợp lệ"),
    }),
  )
  .action(async ({ ctx, parsedInput, bindArgsParsedInputs: [workspaceId] }) => {
    await assertSuperAdmin(workspaceId)
    const entry = await workspaceAllowedEmailService.add({
      workspaceId,
      email: parsedInput.email,
      addedBy: ctx.user.id,
    })
    revalidatePath(`/space/${workspaceId}/settings/admins`)
    return entry
  })

export const removeWorkspaceAllowedEmailAction = workspaceActionClient
  .bindArgsSchemas(workspaceIdrequestParams)
  .inputSchema(
    z.object({
      id: zodBigintAsString(),
    }),
  )
  .action(async ({ parsedInput, bindArgsParsedInputs: [workspaceId] }) => {
    await assertSuperAdmin(workspaceId)
    await workspaceAllowedEmailService.remove({
      workspaceId,
      id: parsedInput.id,
    })
    revalidatePath(`/space/${workspaceId}/settings/admins`)
    return { removed: true }
  })

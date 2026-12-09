import {
  quotaEnforcementService,
  workspaceAllowedEmailService,
  workspaceService,
} from "@chatbotx.io/business"
import { buttonVariants } from "@chatbotx.io/ui/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@chatbotx.io/ui/components/ui/card"
import { getIdFromParams } from "@chatbotx.io/utils"
import Link from "next/link"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { isCommunity } from "@/env"
import { listWorkspaceMembers } from "@/features/workspace-members/queries"
import { getWorkspaceMembersSearchParamsCache } from "@/features/workspace-members/schema/query"
import { WorkspaceAllowedEmailsCard } from "@/features/workspace-members/components/workspace-allowed-emails-card"
import { WorkspaceMembersTable } from "@/features/workspace-members/workspace-members-table"
import { assertCurrentUserCanAccessChatbot } from "@/lib/auth/utils"

export default async function SettingsAdminPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>
}) {
  const workspaceId = getIdFromParams(await params, "workspaceId")
  if (!workspaceId) {
    return notFound()
  }

  const t = await getTranslations()

  await assertCurrentUserCanAccessChatbot(workspaceId)

  const promises = Promise.all([
    listWorkspaceMembers({
      workspaceId,
      ...getWorkspaceMembersSearchParamsCache.parse({}),
    }),
  ])

  const [workspace, allowedEmails] = await Promise.all([
    workspaceService.findById({ id: workspaceId }),
    workspaceAllowedEmailService.listByWorkspace(workspaceId),
  ])
  const teamMembersAtLimit = await quotaEnforcementService.hasReachedLimit({
    userId: workspace.ownerId,
    metric: "teamMembers",
  })

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="font-bold text-xl">{t("admins.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <WorkspaceMembersTable
            promises={promises}
            teamMembersAtLimit={teamMembersAtLimit}
          />
          {!isCommunity() && (
            <div className="mt-6 flex justify-center">
              <Link
                className={buttonVariants({ size: "sm", variant: "outline" })}
                href={`/space/${workspaceId}/audit-logs`}
              >
                {t("admins.adminActivityLogs")}
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      <WorkspaceAllowedEmailsCard
        initialEmails={allowedEmails}
        workspaceId={workspaceId}
      />
    </>
  )
}

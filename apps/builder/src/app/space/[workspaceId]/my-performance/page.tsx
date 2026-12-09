import { conversationService } from "@chatbotx.io/business"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@chatbotx.io/ui/components/ui/card"
import Link from "next/link"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { resolveMemberGuardedWorkspace } from "@/lib/auth/require-workspace-permission"
import { getCurrentUserAndTargetWorkspace } from "@/lib/auth/utils"

export const dynamic = "force-dynamic"

export default async function MyPerformancePage({
  params,
}: {
  params: Promise<{ workspaceId: string }>
}) {
  const { workspaceId } = await resolveMemberGuardedWorkspace(params)
  const userAndWorkspace = await getCurrentUserAndTargetWorkspace(workspaceId)
  if (!userAndWorkspace) {
    return notFound()
  }

  const { user } = userAndWorkspace
  const [t, summary] = await Promise.all([
    getTranslations("myPerformance"),
    conversationService.getAssignedPerformanceSummary({
      workspaceId,
      userId: user.id,
      limit: 10,
    }),
  ])

  const stats = [
    { label: t("stats.totalAssigned"), value: summary.totalAssigned },
    { label: t("stats.active"), value: summary.activeCount },
    { label: t("stats.awaitingReply"), value: summary.awaitingReplyCount },
    { label: t("stats.replied"), value: summary.repliedCount },
    { label: t("stats.completed"), value: summary.completedCount },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-semibold text-2xl tracking-tight">{t("title")}</h1>
        <p className="text-muted-foreground text-sm">
          {t("subtitle", { name: user.name || user.email })}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {stats.map((stat) => (
          <Card key={stat.label}>
            <CardHeader className="pb-2">
              <CardDescription>{stat.label}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="font-bold text-2xl">{stat.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("recentTitle")}</CardTitle>
          <CardDescription>{t("recentDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          {summary.recentAssigned.length === 0 ? (
            <p className="text-muted-foreground text-sm">{t("empty")}</p>
          ) : (
            <ul className="divide-y rounded-md border">
              {summary.recentAssigned.map((item) => {
                const statusLabel = item.archivedAt
                  ? t("status.completed")
                  : item.adminRepliedAt
                    ? t("status.replied")
                    : t("status.active")

                return (
                  <li
                    className="flex items-center justify-between px-4 py-3 text-sm"
                    key={item.id}
                  >
                    <div className="space-y-0.5">
                      <div className="font-medium">
                        {t("conversationLabel", { id: item.id })}
                      </div>
                      <div className="text-muted-foreground text-xs">
                        {statusLabel}
                      </div>
                    </div>
                    <Link
                      className="font-medium text-primary text-sm hover:underline"
                      href={`/space/${workspaceId}/inbox?conversationId=${item.id}`}
                    >
                      {t("openInInbox")}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

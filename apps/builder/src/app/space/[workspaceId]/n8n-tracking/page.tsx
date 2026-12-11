import { n8nInteractionLogService } from "@chatbotx.io/business/n8n-log"
import {
  n8nInteractionDirections,
  n8nInteractionStatuses,
} from "@chatbotx.io/database/partials"
import {
  N8nTrackingDashboard,
  type N8nTrackingFiltersState,
} from "@/features/n8n-logs/components/n8n-tracking-dashboard"
import { resolveGuardedWorkspaceId } from "@/lib/auth/require-workspace-permission"

type SearchParams = Promise<{
  from?: string
  to?: string
  userId?: string
  workflowName?: string
  direction?: string
  status?: string
  search?: string
  page?: string
}>

const parseStartOfDay = (dateStr?: string): Date | undefined => {
  if (!dateStr) return undefined
  const trimmed = dateStr.trim()
  if (!trimmed) return undefined
  const parsed = new Date(`${trimmed}T00:00:00.000+07:00`)
  return Number.isNaN(parsed.getTime()) ? undefined : parsed
}

const parseEndOfDay = (dateStr?: string): Date | undefined => {
  if (!dateStr) return undefined
  const trimmed = dateStr.trim()
  if (!trimmed) return undefined
  const parsed = new Date(`${trimmed}T23:59:59.999+07:00`)
  return Number.isNaN(parsed.getTime()) ? undefined : parsed
}

export default async function N8nTrackingPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>
  searchParams: SearchParams
}) {
  const workspaceId = await resolveGuardedWorkspaceId(params, "analytics")
  const sp = await searchParams

  const perPage = 30
  const pageNum = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1)
  const parsedDirection = n8nInteractionDirections.safeParse(sp.direction)
  const parsedStatus = n8nInteractionStatuses.safeParse(sp.status)

  const fromDate = parseStartOfDay(sp.from)
  const toDate = parseEndOfDay(sp.to)

  const filters: N8nTrackingFiltersState = {
    from: sp.from ?? "",
    to: sp.to ?? "",
    userId: sp.userId ?? "",
    workflowName: sp.workflowName ?? "",
    direction: parsedDirection.success ? parsedDirection.data : "",
    status: parsedStatus.success ? parsedStatus.data : "",
    search: sp.search ?? "",
    page: pageNum,
    perPage,
  }

  const [summary, logs, workflowOptions] = await Promise.all([
    n8nInteractionLogService.getEvaluationSummary({
      workspaceId,
      userId: filters.userId || undefined,
      workflowName: filters.workflowName || undefined,
      direction: parsedDirection.success ? parsedDirection.data : undefined,
      status: parsedStatus.success ? parsedStatus.data : undefined,
      from: fromDate,
      to: toDate,
    }),
    n8nInteractionLogService.list({
      workspaceId,
      userId: filters.userId || undefined,
      workflowName: filters.workflowName || undefined,
      direction: parsedDirection.success ? parsedDirection.data : undefined,
      status: parsedStatus.success ? parsedStatus.data : undefined,
      from: fromDate,
      to: toDate,
      search: filters.search || undefined,
      limit: perPage,
      offset: (pageNum - 1) * perPage,
    }),
    n8nInteractionLogService.listDistinctWorkflows(workspaceId),
  ])

  return (
    <N8nTrackingDashboard
      workspaceId={workspaceId}
      filters={filters}
      summary={summary}
      logs={logs}
      workflowOptions={workflowOptions}
    />
  )
}

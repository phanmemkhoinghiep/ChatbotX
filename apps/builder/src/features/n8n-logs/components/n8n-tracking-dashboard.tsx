"use client"

import type {
  N8nAgentEvaluationSummary,
  N8nEvaluationSummaryResult,
  N8nInteractionLogItem,
} from "@chatbotx.io/database/repositories"
import { Badge } from "@chatbotx.io/ui/components/ui/badge"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@chatbotx.io/ui/components/ui/card"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@chatbotx.io/ui/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@chatbotx.io/ui/components/ui/table"
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@chatbotx.io/ui/components/ui/tabs"
import { ExternalLinkIcon, RefreshCwIcon, SearchIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useState, useTransition } from "react"

export type N8nTrackingFiltersState = {
  from: string
  to: string
  userId: string
  workflowName: string
  direction: string
  status: string
  search: string
  page: number
  perPage: number
}

type Props = {
  workspaceId: string
  filters: N8nTrackingFiltersState
  summary: N8nEvaluationSummaryResult
  logs: {
    items: N8nInteractionLogItem[]
    total: number
  }
  workflowOptions: Array<{
    workflowName: string | null
    workflowId: string | null
  }>
}

const formatTimestamp = (value: Date | string | null | undefined) => {
  if (!value) return "—"
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleString("vi-VN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

const formatSeconds = (seconds: number | null | undefined) => {
  if (seconds === null || seconds === undefined) return "—"
  if (seconds < 60) return `${seconds}s`
  const mins = Math.floor(seconds / 60)
  const rem = Math.round(seconds % 60)
  return `${mins}m ${rem}s`
}

const statusBadgeVariant = (status: string) => {
  if (status === "failed") return "destructive" as const
  if (status === "pending") return "secondary" as const
  return "default" as const
}

const directionBadgeVariant = (direction: string) => {
  if (direction === "outbound") return "default" as const
  if (direction === "inbound") return "secondary" as const
  return "outline" as const
}

export function N8nTrackingDashboard({
  workspaceId,
  filters,
  summary,
  logs,
  workflowOptions,
}: Props) {
  const t = useTranslations("n8nTracking")
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const [draft, setDraft] = useState<N8nTrackingFiltersState>(filters)

  const navigateWithFilters = (next: N8nTrackingFiltersState) => {
    const params = new URLSearchParams()
    if (next.from) params.set("from", next.from)
    if (next.to) params.set("to", next.to)
    if (next.userId) params.set("userId", next.userId)
    if (next.workflowName) params.set("workflowName", next.workflowName)
    if (next.direction) params.set("direction", next.direction)
    if (next.status) params.set("status", next.status)
    if (next.search.trim()) params.set("search", next.search.trim())
    if (next.page > 1) params.set("page", String(next.page))

    const query = params.toString()
    startTransition(() => {
      router.push(
        query
          ? `/space/${workspaceId}/n8n-tracking?${query}`
          : `/space/${workspaceId}/n8n-tracking`,
      )
    })
  }

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault()
    navigateWithFilters({ ...draft, page: 1 })
  }

  const handleReset = () => {
    const empty: N8nTrackingFiltersState = {
      from: "",
      to: "",
      userId: "",
      workflowName: "",
      direction: "",
      status: "",
      search: "",
      page: 1,
      perPage: filters.perPage,
    }
    setDraft(empty)
    navigateWithFilters(empty)
  }

  const totalCount = summary.totals.totalInteractions
  const successRate =
    totalCount > 0
      ? Math.round((summary.totals.successCount / totalCount) * 100)
      : 0
  const attributedPct =
    totalCount > 0
      ? Math.round((summary.totals.attributedToAgentCount / totalCount) * 100)
      : 0

  const startIndex =
    logs.total === 0 ? 0 : (filters.page - 1) * filters.perPage + 1
  const endIndex = Math.min(filters.page * filters.perPage, logs.total)
  const totalPages = Math.max(1, Math.ceil(logs.total / filters.perPage))

  const distinctWorkflowNames = Array.from(
    new Set(
      workflowOptions
        .map((w) => w.workflowName || w.workflowId)
        .filter((v): v is string => Boolean(v)),
    ),
  )

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-semibold text-2xl tracking-tight">{t("title")}</h1>
          <p className="text-muted-foreground text-sm">{t("subtitle")}</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={isPending}
          onClick={() => startTransition(() => router.refresh())}
        >
          <RefreshCwIcon
            className={`mr-2 size-4 ${isPending ? "animate-spin" : ""}`}
          />
          {t("refresh")}
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <form
            onSubmit={handleApply}
            className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7"
          >
            <div className="relative xl:col-span-2">
              <SearchIcon className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
              <Input
                value={draft.search}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, search: e.target.value }))
                }
                placeholder={t("filters.searchPlaceholder")}
                className="pl-8"
              />
            </div>

            <Select
              value={draft.userId || "ALL"}
              onValueChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  // Base UI's Select is generic: khong khai bao `items` thi gia
                  // tri ra kieu `unknown`, nen ep string o day.
                  userId: val === "ALL" ? "" : String(val),
                }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder={t("filters.allAgents")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t("filters.allAgents")}</SelectItem>
                {summary.agents.map((agent) => (
                  <SelectItem key={agent.userId} value={agent.userId}>
                    {agent.userName || agent.userEmail}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={draft.workflowName || "ALL"}
              onValueChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  // Base UI's Select is generic: khong khai bao `items` thi gia
                  // tri ra kieu `unknown`, nen ep string o day.
                  workflowName: val === "ALL" ? "" : String(val),
                }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder={t("filters.allWorkflows")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t("filters.allWorkflows")}</SelectItem>
                {distinctWorkflowNames.map((wf) => (
                  <SelectItem key={wf} value={wf}>
                    {wf}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={draft.direction || "ALL"}
              onValueChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  // Base UI's Select is generic: khong khai bao `items` thi gia
                  // tri ra kieu `unknown`, nen ep string o day.
                  direction: val === "ALL" ? "" : String(val),
                }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder={t("filters.allDirections")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">
                  {t("filters.allDirections")}
                </SelectItem>
                <SelectItem value="inbound">{t("directions.inbound")}</SelectItem>
                <SelectItem value="outbound">
                  {t("directions.outbound")}
                </SelectItem>
                <SelectItem value="workflow">
                  {t("directions.workflow")}
                </SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={draft.status || "ALL"}
              onValueChange={(val) =>
                setDraft((prev) => ({
                  ...prev,
                  // Base UI's Select is generic: khong khai bao `items` thi gia
                  // tri ra kieu `unknown`, nen ep string o day.
                  status: val === "ALL" ? "" : String(val),
                }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder={t("filters.allStatuses")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t("filters.allStatuses")}</SelectItem>
                <SelectItem value="success">{t("statuses.success")}</SelectItem>
                <SelectItem value="failed">{t("statuses.failed")}</SelectItem>
                <SelectItem value="pending">{t("statuses.pending")}</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-2 xl:col-span-2">
              <Input
                type="date"
                aria-label={t("filters.fromDate")}
                value={draft.from}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, from: e.target.value }))
                }
              />
              <Input
                type="date"
                aria-label={t("filters.toDate")}
                value={draft.to}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, to: e.target.value }))
                }
              />
            </div>

            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" disabled={isPending}>
                {t("filters.apply")}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isPending}
                onClick={handleReset}
              >
                {t("filters.reset")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t("kpi.totalInteractions")}</CardDescription>
            <CardTitle className="text-3xl">{totalCount}</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs">
            {t("kpi.breakdown", {
              inbound: summary.totals.inboundCount,
              outbound: summary.totals.outboundCount,
              workflow: summary.totals.workflowCount,
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t("kpi.successRate")}</CardDescription>
            <CardTitle className="text-3xl">{successRate}%</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs">
            {t("kpi.failedCount", { failed: summary.totals.failedCount })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t("kpi.attributedAgents")}</CardDescription>
            <CardTitle className="text-3xl">
              {summary.totals.attributedToAgentCount}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs">
            {t("kpi.attributedShare", { percent: attributedPct })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>{t("kpi.avgLatency")}</CardDescription>
            <CardTitle className="text-3xl">
              {summary.totals.avgLatencyMs !== null
                ? `${summary.totals.avgLatencyMs} ${t("kpi.msUnit")}`
                : t("kpi.noData")}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-xs">
            {t("workflows.title")}: {summary.workflows.length}
          </CardContent>
        </Card>
      </div>

      {/* Tabs: Staff Evaluation / Workflows / Detailed Logs */}
      <Tabs defaultValue="evaluation" className="space-y-4">
        <TabsList>
          <TabsTrigger value="evaluation">
            {t("agents.title")} ({summary.agents.length})
          </TabsTrigger>
          <TabsTrigger value="logs">
            {t("logs.title")} ({logs.total})
          </TabsTrigger>
          <TabsTrigger value="workflows">
            {t("workflows.title")} ({summary.workflows.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="evaluation">
          <Card>
            <CardHeader>
              <CardTitle>{t("agents.title")}</CardTitle>
              <CardDescription>{t("agents.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              {summary.agents.length === 0 ? (
                <p className="py-8 text-center text-muted-foreground text-sm">
                  {t("agents.empty")}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("agents.agent")}</TableHead>
                      <TableHead className="text-right">
                        {t("agents.n8nInteractions")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("agents.inboxReplies")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("agents.avgResponse")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("agents.pipelineJobs")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("agents.workflowsUsed")}
                      </TableHead>
                      <TableHead>{t("agents.lastActivity")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.agents.map((agent: N8nAgentEvaluationSummary) => (
                      <TableRow key={agent.userId}>
                        <TableCell>
                          <div className="font-medium">
                            {agent.userName || agent.userEmail}
                          </div>
                          <div className="text-muted-foreground text-xs">
                            {agent.userEmail} · ID: <code>{agent.userId}</code>
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="font-semibold">
                            {agent.n8nTotalInteractions}
                          </div>
                          <div className="text-muted-foreground text-xs">
                            {agent.n8nInboundCount} / {agent.n8nOutboundCount}
                            {agent.n8nFailedCount > 0 ? (
                              <span className="ml-1 text-destructive">
                                ({agent.n8nFailedCount} err)
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="font-medium">
                            {agent.humanMessagesSent}
                          </div>
                          <div className="text-muted-foreground text-xs">
                            {agent.apiChannelReplies} {t("agents.apiReplies")}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div>{formatSeconds(agent.avgResponseSeconds)}</div>
                          <div className="text-muted-foreground text-xs">
                            SLA: {agent.slaMetCount}/{agent.responseCount}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <span className="font-medium">
                            {agent.pipelineActionsCount}
                          </span>{" "}
                          <span className="text-muted-foreground text-xs">
                            ({agent.pipelineWonCount} won)
                          </span>
                        </TableCell>
                        <TableCell className="text-right">
                          {agent.n8nDistinctWorkflowsCount}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          {formatTimestamp(agent.lastN8nActivityAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="logs">
          <Card>
            <CardHeader>
              <CardTitle>{t("logs.title")}</CardTitle>
              <CardDescription>{t("logs.description")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {logs.items.length === 0 ? (
                <p className="py-8 text-center text-muted-foreground text-sm">
                  {t("logs.empty")}
                </p>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("logs.timestamp")}</TableHead>
                        <TableHead>{t("logs.agent")}</TableHead>
                        <TableHead>{t("logs.workflowAction")}</TableHead>
                        <TableHead>{t("logs.directionChannel")}</TableHead>
                        <TableHead>{t("logs.content")}</TableHead>
                        <TableHead>{t("logs.statusLatency")}</TableHead>
                        <TableHead>{t("logs.links")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {logs.items.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="whitespace-nowrap text-xs">
                            {formatTimestamp(item.occurredAt)}
                          </TableCell>
                          <TableCell>
                            {item.userId ? (
                              <div>
                                <div className="font-medium text-sm">
                                  {item.userName || item.userEmail}
                                </div>
                                <div className="text-muted-foreground text-xs">
                                  <code>{item.userId}</code>
                                </div>
                              </div>
                            ) : (
                              <Badge variant="outline">
                                {item.senderType} ({t("logs.systemOrContact")})
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium text-sm">
                              {item.workflowName || item.workflowId || "—"}
                            </div>
                            <div className="text-muted-foreground text-xs">
                              {item.action}
                              {item.executionId ? (
                                <span className="ml-1">
                                  · exec: <code>{item.executionId}</code>
                                </span>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Badge
                                variant={directionBadgeVariant(item.direction)}
                              >
                                {t(`directions.${item.direction}`)}
                              </Badge>
                              <span className="text-muted-foreground text-xs">
                                {item.inboxName || item.channel}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="max-w-md">
                            <p className="line-clamp-3 break-words text-sm">
                              {item.content || "—"}
                            </p>
                            {item.contactName ||
                            item.contactEmail ||
                            item.contactPhone ? (
                              <div className="mt-1 text-muted-foreground text-xs">
                                Contact:{" "}
                                {item.contactName ||
                                  item.contactEmail ||
                                  item.contactPhone}
                              </div>
                            ) : null}
                            {item.errorMessage ? (
                              <div className="mt-1 text-destructive text-xs">
                                {item.errorMessage}
                              </div>
                            ) : null}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Badge variant={statusBadgeVariant(item.status)}>
                                {t(`statuses.${item.status}`)}
                              </Badge>
                              <span className="text-muted-foreground text-xs">
                                {item.latencyMs !== null
                                  ? `${item.latencyMs} ms`
                                  : "—"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            {item.conversationId ? (
                              <Link
                                href={`/space/${workspaceId}/inbox?conversationId=${item.conversationId}`}
                                className="inline-flex items-center gap-1 text-primary text-xs hover:underline"
                              >
                                {t("logs.openConversation")}
                                <ExternalLinkIcon className="size-3" />
                              </Link>
                            ) : (
                              <span className="text-muted-foreground text-xs">
                                —
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>

                  <div className="flex items-center justify-between pt-2 text-muted-foreground text-xs">
                    <span>
                      {t("logs.showing", {
                        start: startIndex,
                        end: endIndex,
                        total: logs.total,
                      })}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={filters.page <= 1 || isPending}
                        onClick={() =>
                          navigateWithFilters({
                            ...filters,
                            page: filters.page - 1,
                          })
                        }
                      >
                        {t("logs.prev")}
                      </Button>
                      <span>
                        {filters.page} / {totalPages}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={filters.page >= totalPages || isPending}
                        onClick={() =>
                          navigateWithFilters({
                            ...filters,
                            page: filters.page + 1,
                          })
                        }
                      >
                        {t("logs.next")}
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="workflows">
          <Card>
            <CardHeader>
              <CardTitle>{t("workflows.title")}</CardTitle>
              <CardDescription>{t("workflows.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              {summary.workflows.length === 0 ? (
                <p className="py-8 text-center text-muted-foreground text-sm">
                  {t("workflows.empty")}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("workflows.workflow")}</TableHead>
                      <TableHead className="text-right">
                        {t("workflows.total")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("workflows.success")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("workflows.failed")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("workflows.agents")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("workflows.avgLatency")}
                      </TableHead>
                      <TableHead>{t("workflows.lastRun")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.workflows.map((wf) => (
                      <TableRow
                        key={`${wf.workflowName ?? "unknown"}-${wf.workflowId ?? "none"}`}
                      >
                        <TableCell>
                          <div className="font-medium">
                            {wf.workflowName || wf.workflowId || "—"}
                          </div>
                          {wf.workflowId ? (
                            <div className="text-muted-foreground text-xs">
                              ID: <code>{wf.workflowId}</code>
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {wf.totalCount}
                        </TableCell>
                        <TableCell className="text-right">
                          {wf.successCount}
                        </TableCell>
                        <TableCell className="text-right text-destructive">
                          {wf.failedCount}
                        </TableCell>
                        <TableCell className="text-right">
                          {wf.distinctUsersCount}
                        </TableCell>
                        <TableCell className="text-right">
                          {wf.avgLatencyMs !== null
                            ? `${wf.avgLatencyMs} ms`
                            : "—"}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          {formatTimestamp(wf.lastOccurredAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

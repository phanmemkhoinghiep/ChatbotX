import {
  and,
  db,
  desc,
  eq,
  gte,
  ilike,
  lte,
  or,
  sql,
} from "../../client"
import type {
  N8nInteractionDirection,
  N8nInteractionMetadata,
  N8nInteractionSenderType,
  N8nInteractionStatus,
} from "../../partials/n8n-log"
import {
  analyticsAgentResponseEventModel,
  analyticsMessageEventModel,
  contactModel,
  inboxModel,
  n8nInteractionLogModel,
  pipelineItemActivityModel,
  userModel,
  workspaceMemberModel,
} from "../../schema"

export type N8nInteractionLogInsert = {
  workspaceId: string
  inboxId?: string | null
  contactId?: string | null
  conversationId?: string | null
  pipelineItemId?: string | null
  userId?: string | null
  senderType?: N8nInteractionSenderType
  direction: N8nInteractionDirection
  channel?: string
  workflowId?: string | null
  workflowName?: string | null
  executionId?: string | null
  action: string
  content?: string | null
  status?: N8nInteractionStatus
  errorMessage?: string | null
  latencyMs?: number | null
  occurredAt?: Date
  metadata?: N8nInteractionMetadata | null
}

export type N8nInteractionLogFilter = {
  workspaceId: string
  userId?: string
  workflowName?: string
  workflowId?: string
  direction?: N8nInteractionDirection
  status?: N8nInteractionStatus
  channel?: string
  contactId?: string
  conversationId?: string
  pipelineItemId?: string
  from?: Date
  to?: Date
  search?: string
}

export type N8nInteractionLogItem = {
  id: string
  workspaceId: string
  inboxId: string | null
  inboxName: string | null
  contactId: string | null
  contactName: string | null
  contactEmail: string | null
  contactPhone: string | null
  conversationId: string | null
  pipelineItemId: string | null
  userId: string | null
  userName: string | null
  userEmail: string | null
  senderType: N8nInteractionSenderType
  direction: N8nInteractionDirection
  channel: string
  workflowId: string | null
  workflowName: string | null
  executionId: string | null
  action: string
  content: string | null
  status: N8nInteractionStatus
  errorMessage: string | null
  latencyMs: number | null
  occurredAt: Date
  createdAt: Date
  metadata: N8nInteractionMetadata | null
}

export type N8nAgentEvaluationSummary = {
  userId: string
  userName: string | null
  userEmail: string
  role: string
  n8nTotalInteractions: number
  n8nInboundCount: number
  n8nOutboundCount: number
  n8nWorkflowCount: number
  n8nSuccessCount: number
  n8nFailedCount: number
  n8nAvgLatencyMs: number | null
  n8nDistinctWorkflowsCount: number
  lastN8nActivityAt: Date | null
  humanMessagesSent: number
  apiChannelReplies: number
  responseCount: number
  avgResponseSeconds: number | null
  slaMetCount: number
  pipelineActionsCount: number
  pipelineWonCount: number
}

export type N8nWorkflowSummary = {
  workflowId: string | null
  workflowName: string | null
  totalCount: number
  inboundCount: number
  outboundCount: number
  workflowCount: number
  successCount: number
  failedCount: number
  avgLatencyMs: number | null
  distinctUsersCount: number
  lastOccurredAt: Date | null
}

export type N8nEvaluationSummaryResult = {
  totals: {
    totalInteractions: number
    inboundCount: number
    outboundCount: number
    workflowCount: number
    successCount: number
    failedCount: number
    attributedToAgentCount: number
    avgLatencyMs: number | null
  }
  agents: N8nAgentEvaluationSummary[]
  workflows: N8nWorkflowSummary[]
}

const buildWhereConditions = (filter: N8nInteractionLogFilter) => {
  const conditions = [eq(n8nInteractionLogModel.workspaceId, filter.workspaceId)]

  if (filter.userId) {
    conditions.push(eq(n8nInteractionLogModel.userId, filter.userId))
  }
  if (filter.workflowName) {
    conditions.push(
      eq(n8nInteractionLogModel.workflowName, filter.workflowName),
    )
  }
  if (filter.workflowId) {
    conditions.push(eq(n8nInteractionLogModel.workflowId, filter.workflowId))
  }
  if (filter.direction) {
    conditions.push(eq(n8nInteractionLogModel.direction, filter.direction))
  }
  if (filter.status) {
    conditions.push(eq(n8nInteractionLogModel.status, filter.status))
  }
  if (filter.channel) {
    conditions.push(eq(n8nInteractionLogModel.channel, filter.channel))
  }
  if (filter.contactId) {
    conditions.push(eq(n8nInteractionLogModel.contactId, filter.contactId))
  }
  if (filter.conversationId) {
    conditions.push(
      eq(n8nInteractionLogModel.conversationId, filter.conversationId),
    )
  }
  if (filter.pipelineItemId) {
    conditions.push(
      eq(n8nInteractionLogModel.pipelineItemId, filter.pipelineItemId),
    )
  }
  if (filter.from) {
    conditions.push(gte(n8nInteractionLogModel.occurredAt, filter.from))
  }
  if (filter.to) {
    conditions.push(lte(n8nInteractionLogModel.occurredAt, filter.to))
  }
  const searchTerm = filter.search?.trim()
  if (searchTerm) {
    const pattern = `%${searchTerm}%`
    const searchCond = or(
      ilike(n8nInteractionLogModel.content, pattern),
      ilike(n8nInteractionLogModel.action, pattern),
      ilike(n8nInteractionLogModel.workflowName, pattern),
      ilike(n8nInteractionLogModel.workflowId, pattern),
      ilike(n8nInteractionLogModel.executionId, pattern),
      ilike(n8nInteractionLogModel.errorMessage, pattern),
    )
    if (searchCond) {
      conditions.push(searchCond)
    }
  }

  return and(...conditions)
}

const insert = async (data: N8nInteractionLogInsert) => {
  const [created] = await db
    .insert(n8nInteractionLogModel)
    .values({
      workspaceId: data.workspaceId,
      inboxId: data.inboxId ?? null,
      contactId: data.contactId ?? null,
      conversationId: data.conversationId ?? null,
      pipelineItemId: data.pipelineItemId ?? null,
      userId: data.userId ?? null,
      senderType: data.senderType ?? "system",
      direction: data.direction,
      channel: data.channel ?? "api",
      workflowId: data.workflowId ?? null,
      workflowName: data.workflowName ?? null,
      executionId: data.executionId ?? null,
      action: data.action,
      content: data.content ?? null,
      status: data.status ?? "success",
      errorMessage: data.errorMessage ?? null,
      latencyMs: data.latencyMs ?? null,
      occurredAt: data.occurredAt ?? new Date(),
      metadata: data.metadata ?? null,
    })
    .returning()

  return created
}

const findWorkspaceMemberUserByEmail = async (
  workspaceId: string,
  email: string,
): Promise<string | null> => {
  const normalized = email.trim().toLowerCase()
  if (!normalized) {
    return null
  }

  const [row] = await db
    .select({ userId: workspaceMemberModel.userId })
    .from(workspaceMemberModel)
    .innerJoin(userModel, eq(workspaceMemberModel.userId, userModel.id))
    .where(
      and(
        eq(workspaceMemberModel.workspaceId, workspaceId),
        sql`LOWER(TRIM(${userModel.email})) = ${normalized}`,
      ),
    )
    .limit(1)

  return row?.userId ?? null
}

const isWorkspaceMember = async (
  workspaceId: string,
  userId: string,
): Promise<boolean> => {
  const [row] = await db
    .select({ id: workspaceMemberModel.id })
    .from(workspaceMemberModel)
    .where(
      and(
        eq(workspaceMemberModel.workspaceId, workspaceId),
        eq(workspaceMemberModel.userId, userId),
      ),
    )
    .limit(1)

  return Boolean(row)
}

const getUserSummaryById = async (
  userId: string,
): Promise<{ id: string; name: string | null; email: string } | null> => {
  const [user] = await db
    .select({
      id: userModel.id,
      name: userModel.name,
      email: userModel.email,
    })
    .from(userModel)
    .where(eq(userModel.id, userId))
    .limit(1)

  return user ?? null
}

const list = async (
  filter: N8nInteractionLogFilter & { limit: number; offset: number },
): Promise<{ items: N8nInteractionLogItem[]; total: number }> => {
  const where = buildWhereConditions(filter)

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: n8nInteractionLogModel.id,
        workspaceId: n8nInteractionLogModel.workspaceId,
        inboxId: n8nInteractionLogModel.inboxId,
        inboxName: inboxModel.name,
        contactId: n8nInteractionLogModel.contactId,
        contactName: contactModel.fullName,
        contactEmail: contactModel.email,
        contactPhone: contactModel.phoneNumber,
        conversationId: n8nInteractionLogModel.conversationId,
        pipelineItemId: n8nInteractionLogModel.pipelineItemId,
        userId: n8nInteractionLogModel.userId,
        userName: userModel.name,
        userEmail: userModel.email,
        senderType: n8nInteractionLogModel.senderType,
        direction: n8nInteractionLogModel.direction,
        channel: n8nInteractionLogModel.channel,
        workflowId: n8nInteractionLogModel.workflowId,
        workflowName: n8nInteractionLogModel.workflowName,
        executionId: n8nInteractionLogModel.executionId,
        action: n8nInteractionLogModel.action,
        content: n8nInteractionLogModel.content,
        status: n8nInteractionLogModel.status,
        errorMessage: n8nInteractionLogModel.errorMessage,
        latencyMs: n8nInteractionLogModel.latencyMs,
        occurredAt: n8nInteractionLogModel.occurredAt,
        createdAt: n8nInteractionLogModel.createdAt,
        metadata: n8nInteractionLogModel.metadata,
      })
      .from(n8nInteractionLogModel)
      .leftJoin(userModel, eq(n8nInteractionLogModel.userId, userModel.id))
      .leftJoin(
        contactModel,
        eq(n8nInteractionLogModel.contactId, contactModel.id),
      )
      .leftJoin(inboxModel, eq(n8nInteractionLogModel.inboxId, inboxModel.id))
      .where(where)
      .orderBy(
        desc(n8nInteractionLogModel.occurredAt),
        desc(n8nInteractionLogModel.id),
      )
      .limit(filter.limit)
      .offset(filter.offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(n8nInteractionLogModel)
      .where(where),
  ])

  return {
    items: rows,
    total: countRows[0]?.total ?? 0,
  }
}

const listDistinctWorkflows = async (
  workspaceId: string,
): Promise<Array<{ workflowName: string | null; workflowId: string | null }>> => {
  return db
    .selectDistinct({
      workflowName: n8nInteractionLogModel.workflowName,
      workflowId: n8nInteractionLogModel.workflowId,
    })
    .from(n8nInteractionLogModel)
    .where(
      and(
        eq(n8nInteractionLogModel.workspaceId, workspaceId),
        or(
          sql`${n8nInteractionLogModel.workflowName} IS NOT NULL`,
          sql`${n8nInteractionLogModel.workflowId} IS NOT NULL`,
        ),
      ),
    )
    .limit(200)
}

const toInt = (val: unknown): number => {
  const num = Number(val ?? 0)
  return Number.isFinite(num) ? Math.round(num) : 0
}

const toNullableFloat = (val: unknown): number | null => {
  if (val === null || val === undefined) {
    return null
  }
  const num = Number(val)
  return Number.isFinite(num) ? Math.round(num * 10) / 10 : null
}

const getEvaluationSummary = async (
  filter: N8nInteractionLogFilter,
): Promise<N8nEvaluationSummaryResult> => {
  const logWhere = buildWhereConditions(filter)

  const msgConditions = [
    eq(analyticsMessageEventModel.workspaceId, filter.workspaceId),
    eq(analyticsMessageEventModel.eventType, "message_human_sent"),
    sql`${analyticsMessageEventModel.adminId} IS NOT NULL`,
  ]
  const respConditions = [
    eq(analyticsAgentResponseEventModel.workspaceId, filter.workspaceId),
  ]
  const pipelineConditions = [
    eq(pipelineItemActivityModel.workspaceId, filter.workspaceId),
    eq(pipelineItemActivityModel.actorKind, "user"),
    sql`${pipelineItemActivityModel.actorUserId} IS NOT NULL`,
  ]

  if (filter.userId) {
    msgConditions.push(eq(analyticsMessageEventModel.adminId, filter.userId))
    respConditions.push(
      eq(analyticsAgentResponseEventModel.adminId, filter.userId),
    )
    pipelineConditions.push(
      eq(pipelineItemActivityModel.actorUserId, filter.userId),
    )
  }
  if (filter.from) {
    msgConditions.push(gte(analyticsMessageEventModel.occurredAt, filter.from))
    respConditions.push(
      gte(analyticsAgentResponseEventModel.occurredAt, filter.from),
    )
    pipelineConditions.push(
      gte(pipelineItemActivityModel.occurredAt, filter.from),
    )
  }
  if (filter.to) {
    msgConditions.push(lte(analyticsMessageEventModel.occurredAt, filter.to))
    respConditions.push(
      lte(analyticsAgentResponseEventModel.occurredAt, filter.to),
    )
    pipelineConditions.push(
      lte(pipelineItemActivityModel.occurredAt, filter.to),
    )
  }

  const memberWhere = filter.userId
    ? and(
        eq(workspaceMemberModel.workspaceId, filter.workspaceId),
        eq(workspaceMemberModel.userId, filter.userId),
      )
    : eq(workspaceMemberModel.workspaceId, filter.workspaceId)

  const [
    members,
    totalsRows,
    n8nByUserRows,
    workflowRows,
    humanMsgRows,
    responseRows,
    pipelineRows,
  ] = await Promise.all([
    db
      .select({
        userId: workspaceMemberModel.userId,
        userName: userModel.name,
        userEmail: userModel.email,
        role: workspaceMemberModel.role,
      })
      .from(workspaceMemberModel)
      .innerJoin(userModel, eq(workspaceMemberModel.userId, userModel.id))
      .where(memberWhere),
    db
      .select({
        totalInteractions: sql<number>`count(*)::int`,
        inboundCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.direction} = 'inbound')::int`,
        outboundCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.direction} = 'outbound')::int`,
        workflowCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.direction} = 'workflow')::int`,
        successCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.status} = 'success')::int`,
        failedCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.status} = 'failed')::int`,
        attributedToAgentCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.userId} IS NOT NULL)::int`,
        avgLatencyMs: sql<number | null>`round(avg(${n8nInteractionLogModel.latencyMs})::numeric, 1)::float`,
      })
      .from(n8nInteractionLogModel)
      .where(logWhere),
    db
      .select({
        userId: n8nInteractionLogModel.userId,
        totalInteractions: sql<number>`count(*)::int`,
        inboundCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.direction} = 'inbound')::int`,
        outboundCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.direction} = 'outbound')::int`,
        workflowCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.direction} = 'workflow')::int`,
        successCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.status} = 'success')::int`,
        failedCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.status} = 'failed')::int`,
        avgLatencyMs: sql<number | null>`round(avg(${n8nInteractionLogModel.latencyMs})::numeric, 1)::float`,
        distinctWorkflowsCount: sql<number>`count(distinct coalesce(${n8nInteractionLogModel.workflowName}, ${n8nInteractionLogModel.workflowId}))::int`,
        lastOccurredAt: sql<Date | null>`max(${n8nInteractionLogModel.occurredAt})`,
      })
      .from(n8nInteractionLogModel)
      .where(and(logWhere, sql`${n8nInteractionLogModel.userId} IS NOT NULL`))
      .groupBy(n8nInteractionLogModel.userId),
    db
      .select({
        workflowId: n8nInteractionLogModel.workflowId,
        workflowName: n8nInteractionLogModel.workflowName,
        totalCount: sql<number>`count(*)::int`,
        inboundCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.direction} = 'inbound')::int`,
        outboundCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.direction} = 'outbound')::int`,
        workflowCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.direction} = 'workflow')::int`,
        successCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.status} = 'success')::int`,
        failedCount: sql<number>`count(*) filter (where ${n8nInteractionLogModel.status} = 'failed')::int`,
        avgLatencyMs: sql<number | null>`round(avg(${n8nInteractionLogModel.latencyMs})::numeric, 1)::float`,
        distinctUsersCount: sql<number>`count(distinct ${n8nInteractionLogModel.userId})::int`,
        lastOccurredAt: sql<Date | null>`max(${n8nInteractionLogModel.occurredAt})`,
      })
      .from(n8nInteractionLogModel)
      .where(logWhere)
      .groupBy(
        n8nInteractionLogModel.workflowId,
        n8nInteractionLogModel.workflowName,
      )
      .orderBy(desc(sql`count(*)`))
      .limit(100),
    db
      .select({
        adminId: analyticsMessageEventModel.adminId,
        humanMessagesSent: sql<number>`count(*)::int`,
        apiChannelReplies: sql<number>`count(*) filter (where ${analyticsMessageEventModel.channel} = 'api')::int`,
      })
      .from(analyticsMessageEventModel)
      .where(and(...msgConditions))
      .groupBy(analyticsMessageEventModel.adminId),
    db
      .select({
        adminId: analyticsAgentResponseEventModel.adminId,
        responseCount: sql<number>`count(*)::int`,
        avgResponseSeconds: sql<number | null>`round(avg(${analyticsAgentResponseEventModel.responseSeconds})::numeric, 1)::float`,
        slaMetCount: sql<number>`count(*) filter (where ${analyticsAgentResponseEventModel.slaMet} = true)::int`,
      })
      .from(analyticsAgentResponseEventModel)
      .where(and(...respConditions))
      .groupBy(analyticsAgentResponseEventModel.adminId),
    db
      .select({
        actorUserId: pipelineItemActivityModel.actorUserId,
        pipelineActionsCount: sql<number>`count(*)::int`,
        pipelineWonCount: sql<number>`count(*) filter (where ${pipelineItemActivityModel.toStatus} = 'won')::int`,
      })
      .from(pipelineItemActivityModel)
      .where(and(...pipelineConditions))
      .groupBy(pipelineItemActivityModel.actorUserId),
  ])

  const n8nByUser = new Map(
    n8nByUserRows
      .filter((r): r is typeof r & { userId: string } => r.userId !== null)
      .map((r) => [r.userId, r]),
  )
  const msgByUser = new Map(
    humanMsgRows
      .filter((r): r is typeof r & { adminId: string } => r.adminId !== null)
      .map((r) => [r.adminId, r]),
  )
  const respByUser = new Map(responseRows.map((r) => [r.adminId, r]))
  const pipelineByUser = new Map(
    pipelineRows
      .filter(
        (r): r is typeof r & { actorUserId: string } => r.actorUserId !== null,
      )
      .map((r) => [r.actorUserId, r]),
  )

  const agents: N8nAgentEvaluationSummary[] = members
    .map((m) => {
      const n8n = n8nByUser.get(m.userId)
      const msg = msgByUser.get(m.userId)
      const resp = respByUser.get(m.userId)
      const pipe = pipelineByUser.get(m.userId)

      return {
        userId: m.userId,
        userName: m.userName,
        userEmail: m.userEmail,
        role: m.role,
        n8nTotalInteractions: toInt(n8n?.totalInteractions),
        n8nInboundCount: toInt(n8n?.inboundCount),
        n8nOutboundCount: toInt(n8n?.outboundCount),
        n8nWorkflowCount: toInt(n8n?.workflowCount),
        n8nSuccessCount: toInt(n8n?.successCount),
        n8nFailedCount: toInt(n8n?.failedCount),
        n8nAvgLatencyMs: toNullableFloat(n8n?.avgLatencyMs),
        n8nDistinctWorkflowsCount: toInt(n8n?.distinctWorkflowsCount),
        lastN8nActivityAt: n8n?.lastOccurredAt
          ? new Date(n8n.lastOccurredAt)
          : null,
        humanMessagesSent: toInt(msg?.humanMessagesSent),
        apiChannelReplies: toInt(msg?.apiChannelReplies),
        responseCount: toInt(resp?.responseCount),
        avgResponseSeconds: toNullableFloat(resp?.avgResponseSeconds),
        slaMetCount: toInt(resp?.slaMetCount),
        pipelineActionsCount: toInt(pipe?.pipelineActionsCount),
        pipelineWonCount: toInt(pipe?.pipelineWonCount),
      }
    })
    .sort((a, b) => {
      const scoreA =
        a.n8nTotalInteractions + a.humanMessagesSent + a.pipelineActionsCount
      const scoreB =
        b.n8nTotalInteractions + b.humanMessagesSent + b.pipelineActionsCount
      return scoreB - scoreA
    })

  const totalsRow = totalsRows[0]
  return {
    totals: {
      totalInteractions: toInt(totalsRow?.totalInteractions),
      inboundCount: toInt(totalsRow?.inboundCount),
      outboundCount: toInt(totalsRow?.outboundCount),
      workflowCount: toInt(totalsRow?.workflowCount),
      successCount: toInt(totalsRow?.successCount),
      failedCount: toInt(totalsRow?.failedCount),
      attributedToAgentCount: toInt(totalsRow?.attributedToAgentCount),
      avgLatencyMs: toNullableFloat(totalsRow?.avgLatencyMs),
    },
    agents,
    workflows: workflowRows.map((w) => ({
      workflowId: w.workflowId,
      workflowName: w.workflowName,
      totalCount: toInt(w.totalCount),
      inboundCount: toInt(w.inboundCount),
      outboundCount: toInt(w.outboundCount),
      workflowCount: toInt(w.workflowCount),
      successCount: toInt(w.successCount),
      failedCount: toInt(w.failedCount),
      avgLatencyMs: toNullableFloat(w.avgLatencyMs),
      distinctUsersCount: toInt(w.distinctUsersCount),
      lastOccurredAt: w.lastOccurredAt ? new Date(w.lastOccurredAt) : null,
    })),
  }
}

export const n8nInteractionLogRepository = {
  insert,
  list,
  listDistinctWorkflows,
  getEvaluationSummary,
  findWorkspaceMemberUserByEmail,
  isWorkspaceMember,
  getUserSummaryById,
}

"use client"

import {
  type ChannelType,
  computeMinimumTotalTimeoutSeconds,
  DEFAULT_AI_TIMEOUT_SECONDS,
  DEFAULT_HUMAN_REPLY_TIMEOUT_SECONDS,
  DEFAULT_TOTAL_TIMEOUT_SECONDS,
  INBOX_AI_TIMEOUT_MAX_SECONDS,
  INBOX_AI_TIMEOUT_MIN_SECONDS,
  INBOX_HUMAN_TIMEOUT_MAX_SECONDS,
  INBOX_HUMAN_TIMEOUT_MIN_SECONDS,
  INBOX_TOTAL_TIMEOUT_MAX_SECONDS,
} from "@chatbotx.io/database/partials"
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
import { Label } from "@chatbotx.io/ui/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@chatbotx.io/ui/components/ui/select"
import { Skeleton } from "@chatbotx.io/ui/components/ui/skeleton"
import { Switch } from "@chatbotx.io/ui/components/ui/switch"
import { Loader2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { useFlowSelectOptions } from "@/features/flows/provider/flow-hook"
import { updateTimeoutConfigAction } from "../actions/update-timeout-config.action"
import { useInboxes, useInvalidateInboxes } from "../provider/inbox-hook"
import type { ListInboxesResponse } from "@chatbotx.io/business"
import { InboxIcon } from "./inbox-icon"

const WORKSPACE_DEFAULT_FLOW_VALUE = "__workspace_default__"

type DraftState = {
  enabled: boolean
  preferHumanFirst: boolean
  humanSeconds: string
  aiSeconds: string
  totalSeconds: string
  flowId: string | null
}

function toPositiveInt(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) {
    return null
  }
  const value = Number(trimmed)
  return Number.isInteger(value) && value > 0 ? value : null
}

function toDraft(inbox: ListInboxesResponse["data"][number]): DraftState {
  const human =
    inbox.humanReplyTimeoutSeconds ?? DEFAULT_HUMAN_REPLY_TIMEOUT_SECONDS
  const ai = inbox.aiTimeoutSeconds ?? DEFAULT_AI_TIMEOUT_SECONDS
  const total =
    inbox.totalTimeoutSeconds ?? computeMinimumTotalTimeoutSeconds(human, ai)

  return {
    enabled: inbox.timeoutConfigEnabled,
    preferHumanFirst: inbox.preferHumanFirst,
    humanSeconds: String(human),
    aiSeconds: String(ai),
    totalSeconds: String(total),
    flowId: inbox.timeoutDefaultReplyFlowId ?? null,
  }
}

export function ChannelTimeoutSettingsCard({
  workspaceId,
}: {
  workspaceId: string
}) {
  const t = useTranslations()
  const { data: inboxes, isLoading } = useInboxes(workspaceId)
  const flowOptions = useFlowSelectOptions()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-bold text-xl">
          {t("inboxes.channelTimeout.title")}
        </CardTitle>
        <CardDescription>
          {t("inboxes.channelTimeout.description")}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {isLoading ? (
          <div className="grid gap-3">
            <Skeleton className="h-24 w-full" />
          </div>
        ) : !inboxes || inboxes.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {t("inboxes.channelTimeout.empty")}
          </p>
        ) : (
          inboxes.map((inbox) => (
            <InboxTimeoutRow
              flowOptions={flowOptions}
              inbox={inbox}
              key={inbox.id}
              workspaceId={workspaceId}
            />
          ))
        )}
      </CardContent>
    </Card>
  )
}

function InboxTimeoutRow({
  workspaceId,
  inbox,
  flowOptions,
}: {
  workspaceId: string
  /**
   * Shape cua API `listAllInboxes` (khong phai `InboxResource` cua UI: API
   * tra mot projection rieng, co cot nullable thi `null`/`undefined` tuy
   * schema). Row chi doc vai truong cua inbox.
   */
  inbox: ListInboxesResponse["data"][number]
  flowOptions: { value: string; label: string }[]
}) {
  const t = useTranslations()
  const invalidateInboxes = useInvalidateInboxes()
  const [draft, setDraft] = useState<DraftState>(() => toDraft(inbox))

  useEffect(() => {
    setDraft(toDraft(inbox))
  }, [inbox])

  const save = useAction(
    updateTimeoutConfigAction.bind(null, workspaceId, inbox.id),
    {
      onSuccess: () => {
        invalidateInboxes()
        toast.success(
          t("messages.updatedSuccess", {
            feature: t("inboxes.channelTimeout.label"),
          }),
        )
      },
      onError: ({ error }) => {
        if (error.serverError) {
          toast.error(error.serverError)
          return
        }
        const fieldIssue = error.validationErrors
          ? Object.values(error.validationErrors).flat().find(Boolean)
          : undefined
        toast.error(
          typeof fieldIssue === "string"
            ? fieldIssue
            : t("messages.unknownError"),
        )
      },
    },
  )

  const humanNum = toPositiveInt(draft.humanSeconds)
  const aiNum = toPositiveInt(draft.aiSeconds)
  const totalNum = toPositiveInt(draft.totalSeconds)

  const humanValid =
    humanNum !== null &&
    humanNum >= INBOX_HUMAN_TIMEOUT_MIN_SECONDS &&
    humanNum <= INBOX_HUMAN_TIMEOUT_MAX_SECONDS
  const aiValid =
    aiNum !== null &&
    aiNum >= INBOX_AI_TIMEOUT_MIN_SECONDS &&
    aiNum <= INBOX_AI_TIMEOUT_MAX_SECONDS
  const minTotal =
    humanValid && aiValid
      ? computeMinimumTotalTimeoutSeconds(humanNum, aiNum)
      : null
  const totalBelowMin =
    minTotal !== null && totalNum !== null && totalNum < minTotal
  const totalValid =
    totalNum !== null &&
    minTotal !== null &&
    totalNum >= minTotal &&
    totalNum <= INBOX_TOTAL_TIMEOUT_MAX_SECONDS

  const formValid = humanValid && aiValid && totalValid
  const busy = save.isPending

  const handleToggleEnabled = (nextEnabled: boolean) => {
    const nextDraft = { ...draft, enabled: nextEnabled }
    setDraft(nextDraft)

    const h =
      toPositiveInt(nextDraft.humanSeconds) ??
      DEFAULT_HUMAN_REPLY_TIMEOUT_SECONDS
    const a = toPositiveInt(nextDraft.aiSeconds) ?? DEFAULT_AI_TIMEOUT_SECONDS
    const min = computeMinimumTotalTimeoutSeconds(h, a)
    const tot = Math.max(
      toPositiveInt(nextDraft.totalSeconds) ?? DEFAULT_TOTAL_TIMEOUT_SECONDS,
      min,
    )

    if (!nextEnabled || formValid || inbox.humanReplyTimeoutSeconds !== null) {
      save.execute({
        timeoutConfigEnabled: nextEnabled,
        preferHumanFirst: nextDraft.preferHumanFirst,
        humanReplyTimeoutSeconds: h,
        aiTimeoutSeconds: a,
        totalTimeoutSeconds: tot,
        timeoutDefaultReplyFlowId: nextDraft.flowId,
      })
    }
  }

  const handleHumanOrAiChange = (
    field: "humanSeconds" | "aiSeconds",
    raw: string,
  ) => {
    setDraft((prev) => {
      const prevHuman = toPositiveInt(prev.humanSeconds)
      const prevAi = toPositiveInt(prev.aiSeconds)
      const prevMin =
        prevHuman !== null && prevAi !== null
          ? computeMinimumTotalTimeoutSeconds(prevHuman, prevAi)
          : null
      const prevTotal = toPositiveInt(prev.totalSeconds)

      const nextHuman =
        field === "humanSeconds" ? toPositiveInt(raw) : prevHuman
      const nextAi = field === "aiSeconds" ? toPositiveInt(raw) : prevAi
      let nextTotalStr = prev.totalSeconds

      if (nextHuman !== null && nextAi !== null) {
        const nextMin = computeMinimumTotalTimeoutSeconds(nextHuman, nextAi)
        if (prevTotal === null || prevTotal < nextMin) {
          nextTotalStr = String(nextMin)
        } else if (prevMin !== null && prevTotal === prevMin) {
          nextTotalStr = String(nextMin)
        }
      }

      return {
        ...prev,
        [field]: raw,
        totalSeconds: nextTotalStr,
      }
    })
  }

  return (
    <div className="rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <InboxIcon
            channel={inbox.channel as ChannelType}
            label={inbox.name}
          />
          <Badge variant="outline">{inbox.channel}</Badge>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor={`timeout-enabled-${inbox.id}`}>
            {t("inboxes.channelTimeout.enable")}
          </Label>
          <Switch
            checked={draft.enabled}
            disabled={busy}
            id={`timeout-enabled-${inbox.id}`}
            onCheckedChange={handleToggleEnabled}
          />
        </div>
      </div>

      {draft.enabled && (
        <form
          className="mt-4 grid gap-4 border-t pt-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!formValid || !humanValid || !aiValid || !totalValid) {
              return
            }
            save.execute({
              timeoutConfigEnabled: true,
              preferHumanFirst: draft.preferHumanFirst,
              humanReplyTimeoutSeconds: humanNum,
              aiTimeoutSeconds: aiNum,
              totalTimeoutSeconds: totalNum,
              timeoutDefaultReplyFlowId: draft.flowId,
            })
          }}
        >
          <div className="flex items-center justify-between gap-3 rounded-md bg-muted/40 px-3 py-2">
            <div className="grid gap-0.5">
              <Label htmlFor={`prefer-human-${inbox.id}`}>
                {t("inboxes.channelTimeout.preferHumanFirst")}
              </Label>
              <p className="text-muted-foreground text-xs">
                {t("inboxes.channelTimeout.preferHumanFirstHint")}
              </p>
            </div>
            <Switch
              checked={draft.preferHumanFirst}
              disabled={busy}
              id={`prefer-human-${inbox.id}`}
              onCheckedChange={(checked) =>
                setDraft((prev) => ({ ...prev, preferHumanFirst: checked }))
              }
            />
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <div className="grid gap-1.5">
              <Label htmlFor={`human-timeout-${inbox.id}`}>
                {t("inboxes.channelTimeout.humanTarget")}
              </Label>
              <Input
                aria-invalid={!humanValid}
                disabled={busy}
                id={`human-timeout-${inbox.id}`}
                max={INBOX_HUMAN_TIMEOUT_MAX_SECONDS}
                min={INBOX_HUMAN_TIMEOUT_MIN_SECONDS}
                onChange={(e) =>
                  handleHumanOrAiChange("humanSeconds", e.target.value)
                }
                required
                step={1}
                type="number"
                value={draft.humanSeconds}
              />
              <p className="text-muted-foreground text-xs">
                {t("inboxes.channelTimeout.humanTargetHint")}
              </p>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor={`ai-timeout-${inbox.id}`}>
                {t("inboxes.channelTimeout.aiTarget")}
              </Label>
              <Input
                aria-invalid={!aiValid}
                disabled={busy}
                id={`ai-timeout-${inbox.id}`}
                max={INBOX_AI_TIMEOUT_MAX_SECONDS}
                min={INBOX_AI_TIMEOUT_MIN_SECONDS}
                onChange={(e) =>
                  handleHumanOrAiChange("aiSeconds", e.target.value)
                }
                required
                step={1}
                type="number"
                value={draft.aiSeconds}
              />
              <p className="text-muted-foreground text-xs">
                {t("inboxes.channelTimeout.aiTargetHint")}
              </p>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor={`total-timeout-${inbox.id}`}>
                {t("inboxes.channelTimeout.totalTarget")}
              </Label>
              <Input
                aria-invalid={!totalValid}
                disabled={busy}
                id={`total-timeout-${inbox.id}`}
                max={INBOX_TOTAL_TIMEOUT_MAX_SECONDS}
                min={minTotal ?? 10}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, totalSeconds: e.target.value }))
                }
                required
                step={1}
                type="number"
                value={draft.totalSeconds}
              />
              {totalBelowMin && minTotal !== null ? (
                <p className="font-medium text-destructive text-xs">
                  {t("inboxes.channelTimeout.totalBelowMinError", {
                    min: minTotal,
                    human: humanNum ?? 0,
                    ai: aiNum ?? 0,
                  })}
                </p>
              ) : (
                <p className="text-muted-foreground text-xs">
                  {minTotal !== null
                    ? t("inboxes.channelTimeout.totalMinimumHint", {
                        min: minTotal,
                        human: humanNum ?? 0,
                        ai: aiNum ?? 0,
                      })
                    : t("inboxes.channelTimeout.totalTargetHint")}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-1.5 md:max-w-md">
            <Label htmlFor={`timeout-flow-${inbox.id}`}>
              {t("inboxes.channelTimeout.defaultFlow")}
            </Label>
            <Select
              disabled={busy}
              onValueChange={(value) =>
                setDraft((prev) => ({
                  ...prev,
                  // Base UI's Select khong khai bao `items` -> gia tri `unknown`.
                  flowId:
                    value === WORKSPACE_DEFAULT_FLOW_VALUE
                      ? null
                      : String(value),
                }))
              }
              value={draft.flowId ?? WORKSPACE_DEFAULT_FLOW_VALUE}
            >
              <SelectTrigger id={`timeout-flow-${inbox.id}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={WORKSPACE_DEFAULT_FLOW_VALUE}>
                  {t("inboxes.channelTimeout.useWorkspaceDefault")}
                </SelectItem>
                {flowOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-muted-foreground text-xs">
              {t("inboxes.channelTimeout.defaultFlowHint")}
            </p>
          </div>

          <div className="flex justify-end">
            <Button disabled={!formValid || busy} type="submit">
              {busy && <Loader2Icon className="mr-2 size-4 animate-spin" />}
              {t("actions.save")}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

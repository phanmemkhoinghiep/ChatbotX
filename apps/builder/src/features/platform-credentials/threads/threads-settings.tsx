"use client"

import {
  type ThreadsCredentialPublic,
  type ThreadsCredentialUpdate,
  threadsCredentialUpdateSchema,
} from "@chatbotx.io/database/partials"
import { InputField } from "@chatbotx.io/ui/components/form/input-field"
import type { MetaAppPurpose } from "@chatbotx.io/utils"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@chatbotx.io/ui/components/ui/select"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@chatbotx.io/ui/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@chatbotx.io/ui/components/ui/dialog"
import { Form } from "@chatbotx.io/ui/components/ui/form"
import { zodResolver } from "@hookform/resolvers/zod"
import { SiThreads, SiThreadsHex } from "@icons-pack/react-simple-icons"
import { useHookFormAction } from "@next-safe-action/adapter-react-hook-form/hooks"
import { CopyIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { toast } from "sonner"
import { z } from "zod"
import { useClipboard } from "@/hooks/use-clipboard"
import { CredentialFallbackNote } from "../credential-fallback-note"
import { DeleteCredentialDialog } from "../delete-credential-dialog"
import { useCredentialScope } from "../provider/credential-scope-context"
import { deleteThreadsSettingsAction } from "./delete-threads-settings.action"
import { updateThreadsSettingAction } from "./update-threads-settings.action"
import { buildThreadsWebhookUrl } from "./webhook-url"

export function ThreadsSettings({
  publicConfig,
  isInherited = false,
  callbackOrigin,
  credentialType = "threads",
}: {
  publicConfig: ThreadsCredentialPublic | null
  isInherited?: boolean
  /** Origin to register with Meta. See `ZaloSettings`' equivalent prop. */
  callbackOrigin: string
  /** `threads` (ung dung nhan tin) hoac `threadsPublishing` (ung dung danh bai). */
  credentialType?: "threads" | "threadsPublishing"
}) {
  const t = useTranslations()
  const { handleCopy } = useClipboard()
  const webhookUrl = buildThreadsWebhookUrl(publicConfig?.clientId)
  const authCallbackUrl = `${callbackOrigin}/integrations/threads/callback`
  const title =
    credentialType === "threadsPublishing"
      ? t("fields.publishingApp.label", { network: "Threads" })
      : t("fields.threads.label")

  return (
    <Card>
      <CardHeader className="items-center justify-center">
        <CardTitle className="flex items-center gap-2">
          <SiThreads
            className="size-6 dark:fill-zinc-100"
            fill={SiThreadsHex}
          />
          <span>{title}</span>
        </CardTitle>
        <CardAction>
          <EditThreadsSettingsDialog
            credentialType={credentialType}
            publicConfig={publicConfig}
          />
        </CardAction>
      </CardHeader>
      <CardContent>
        {publicConfig?.clientId ? (
          <div className="flex flex-col gap-4">
            <CredentialRow
              label={t("fields.appId.label")}
              onCopy={handleCopy}
              value={publicConfig.clientId}
            />
            <CredentialRow
              label={t("fields.authCallbackUrl.label")}
              onCopy={handleCopy}
              value={authCallbackUrl}
            />
            <CredentialRow
              label={t("fields.webhookUrl.label")}
              onCopy={handleCopy}
              value={webhookUrl}
            />
            <CredentialRow
              label={t("fields.webhookVerifyToken.label")}
              onCopy={handleCopy}
              value={publicConfig.verifyToken}
            />
          </div>
        ) : (
          <CredentialFallbackNote isInherited={isInherited} />
        )}
      </CardContent>
    </Card>
  )
}

function CredentialRow(props: {
  label: string
  value: string
  onCopy: (value: string) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="font-bold">{props.label}:</div>
      <div className="flex items-center gap-2">
        <span className="truncate">{props.value}</span>
        <Button
          className="flex-none"
          onClick={() => props.onCopy(props.value)}
          size="icon"
          type="button"
          variant="outline"
        >
          <CopyIcon className="size-4" />
        </Button>
      </div>
    </div>
  )
}

function EditThreadsSettingsDialog({
  publicConfig,
  credentialType = "threads",
}: {
  publicConfig: ThreadsCredentialPublic | null
  credentialType?: "threads" | "threadsPublishing"
}) {
  const t = useTranslations()
  const [open, setOpen] = useState(false)
  const router = useRouter()

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger
        render={
          <Button size="sm" type="button">
            {t("actions.edit")}
          </Button>
        }
      />
      <DialogContent>
        <DialogTitle>
          {t("messages.editFeature", { feature: t("fields.threads.label") })}
        </DialogTitle>
        <EditThreadsSettingsForm
          credentialType={credentialType}
          onClose={() => {
            setOpen(false)
            router.refresh()
          }}
          publicConfig={publicConfig}
        />
      </DialogContent>
    </Dialog>
  )
}

function EditThreadsSettingsForm({
  publicConfig,
  onClose,
  credentialType = "threads",
}: {
  publicConfig: ThreadsCredentialPublic | null
  onClose?: () => void
  credentialType?: "threads" | "threadsPublishing"
}) {
  const t = useTranslations()
  const scope = useCredentialScope()
  const { form, handleSubmitWithAction } = useHookFormAction(
    updateThreadsSettingAction.bind(null, scope),
    zodResolver(
      threadsCredentialUpdateSchema.extend({
        credentialType: z
          .enum(["threads", "threadsPublishing"])
          .default("threads"),
      }),
    ),
    {
      actionProps: {
        onSuccess: () => onClose?.(),
        onError: ({ error }) => {
          if (error.serverError) {
            toast.error(error.serverError)
          }
        },
      },
      formProps: {
        mode: "onChange",
        defaultValues: {
          clientId: publicConfig?.clientId ?? "",
          version: publicConfig?.version ?? "v1.0",
          verifyToken: publicConfig?.verifyToken ?? "",
          clientSecret: "",
          purpose: publicConfig?.purpose ?? undefined,
          credentialType,
        } satisfies ThreadsCredentialUpdate & {
          credentialType: "threads" | "threadsPublishing"
        },
      },
    },
  )

  const { execute: executeDelete, isPending: isDeleting } = useAction(
    deleteThreadsSettingsAction.bind(null, scope),
    {
      onSuccess: () => {
        toast.success(
          t("messages.deletedSuccess", { feature: t("fields.threads.label") }),
        )
        onClose?.()
      },
      onError: ({ error }) =>
        error.serverError && toast.error(error.serverError),
    },
  )

  return (
    <Form {...form}>
      <form className="flex flex-col gap-4" onSubmit={handleSubmitWithAction}>
        {/* Ung dung danh bai luon xin quyen dang bai: muc dich cua no la chinh
            danh bai, nen khong co lua chon. */}
        {credentialType === "threadsPublishing" ? null : (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">
              {t("fields.appPurpose.label")}
            </span>
            <Select
              onValueChange={(value) => {
                const next = String(value);
                form.setValue(
                  "purpose",
                  next === "default" ? undefined : (next as MetaAppPurpose),
                );
              }}
              value={form.watch("purpose") ?? "default"}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">
                  {t("fields.appPurpose.default")}
                </SelectItem>
                <SelectItem value="messaging">
                  {t("fields.appPurpose.messaging")}
                </SelectItem>
                <SelectItem value="publishing">
                  {t("fields.appPurpose.publishing")}
                </SelectItem>
                <SelectItem value="ads">
                  {t("fields.appPurpose.ads")}
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-muted-foreground text-xs">
              {t("fields.appPurpose.hint")}
            </p>
          </div>
        )}

        <InputField label={t("fields.appId.label")} name="clientId" required />
        <InputField
          label={t("fields.appSecret.label")}
          name="clientSecret"
          required
          type="password"
        />
        <InputField label={t("fields.version.label")} name="version" required />
        <InputField
          label={t("fields.webhookVerifyToken.label")}
          name="verifyToken"
          required
        />
        <div className="flex justify-between gap-2">
          <DeleteCredentialDialog
            feature={t("fields.threads.label")}
            isDeleting={isDeleting}
            onConfirm={() => executeDelete({ credentialType })}
          />
          <Button type="submit">{t("actions.save")}</Button>
        </div>
      </form>
    </Form>
  )
}

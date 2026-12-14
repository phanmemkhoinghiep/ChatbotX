"use client"

import {
  type MessengerCredentialPublic,
  type MessengerCredentialUpdate,
  messengerCredentialUpdateSchema,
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
import { SiMessenger, SiMessengerHex } from "@icons-pack/react-simple-icons"
import { useHookFormAction } from "@next-safe-action/adapter-react-hook-form/hooks"
import { CopyIcon, Loader2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { z } from "zod"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { toast } from "sonner"
import { useClipboard } from "@/hooks/use-clipboard"
import { CredentialFallbackNote } from "../credential-fallback-note"
import { DeleteCredentialDialog } from "../delete-credential-dialog"
import { useCredentialScope } from "../provider/credential-scope-context"
import { deleteMessengerSettingsAction } from "./delete-messenger-settings.action"
import { updateMessengerSettingAction } from "./update-messenger-settings.action"

export function MessengerSettings({
  publicConfig,
  isInherited = false,
  callbackOrigin,
  webhookUrl,
  credentialType = "messenger",
}: {
  publicConfig: MessengerCredentialPublic | null
  isInherited?: boolean
  /**
   * Loai credential cua the nay: `messenger` (ung dung nhan tin),
   * `messengerAds` (ung dung quang cao — app rieng, khong xin quyen ads cho
   * app nhan tin) hoac `messengerPublishing` (ung dung danh bai).
   */
  credentialType?: "messenger" | "messengerAds" | "messengerPublishing"
  /**
   * Origin to register with Meta: the broker for inherited credentials, the
   * reseller's own active custom domain (or the `<your-domain.com>`
   * placeholder when none is active yet) for a tenant-owned credential. See
   * `lib/provider-origin.ts`.
   */
  callbackOrigin: string
  webhookUrl: string
}) {
  const t = useTranslations()
  const { handleCopy } = useClipboard()
  const authCallbackUrl = `${callbackOrigin}/integrations/messenger/callback`
  const title =
    credentialType === "messengerAds"
      ? "Facebook Ads"
      : credentialType === "messengerPublishing"
        ? t("fields.publishingApp.label", { network: "Facebook" })
        : "Messenger"

  return (
    <Card>
      <CardHeader className="items-center justify-center">
        <CardTitle className="flex items-center gap-2">
          <SiMessenger className="size-6" fill={SiMessengerHex} />
          <span>{title}</span>
        </CardTitle>
        <CardAction>
          <EditMessengerSettingsDialog
            credentialType={credentialType}
            publicConfig={publicConfig}
          />
        </CardAction>
      </CardHeader>
      <CardContent>
        {publicConfig?.clientId ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col">
              <div className="font-bold">{t("fields.appId.label")}:</div>
              <div className="flex items-center gap-2">
                <span className="truncate">{publicConfig.clientId}</span>
                <Button
                  className="flex-none"
                  onClick={() => handleCopy(publicConfig.clientId)}
                  size="icon"
                  type="button"
                  variant="outline"
                >
                  <CopyIcon className="size-4" />
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="font-bold">
                {t("fields.authCallbackUrl.label")}:
              </div>
              <div className="flex items-center gap-2">
                <span className="truncate">{authCallbackUrl}</span>
                <Button
                  className="flex-none"
                  onClick={() => handleCopy(authCallbackUrl)}
                  size="icon"
                  type="button"
                  variant="outline"
                >
                  <CopyIcon className="size-4" />
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="font-bold">{t("fields.webhookUrl.label")}:</div>
              <div className="flex items-center gap-2">
                <span className="truncate">{webhookUrl}</span>
                <Button
                  className="flex-none"
                  onClick={() => handleCopy(webhookUrl)}
                  size="icon"
                  type="button"
                  variant="outline"
                >
                  <CopyIcon className="size-4" />
                </Button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="font-bold">
                {t("fields.webhookVerifyToken.label")}:
              </div>
              <div className="flex items-center gap-2">
                <span className="truncate">{publicConfig.verifyToken}</span>
                <Button
                  className="flex-none"
                  onClick={() => handleCopy(publicConfig.verifyToken)}
                  size="icon"
                  type="button"
                  variant="outline"
                >
                  <CopyIcon className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <CredentialFallbackNote isInherited={isInherited} />
        )}
      </CardContent>
    </Card>
  )
}

export function EditMessengerSettingsDialog({
  publicConfig,
  credentialType = "messenger",
}: {
  publicConfig: MessengerCredentialPublic | null
  credentialType?: "messenger" | "messengerAds" | "messengerPublishing"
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
          {t("messages.editFeature", { feature: "Messenger" })}
        </DialogTitle>

        <EditMessengerSettingsForm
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

export function EditMessengerSettingsForm({
  publicConfig,
  onClose,
  credentialType = "messenger",
}: {
  publicConfig: MessengerCredentialPublic | null
  onClose?: () => void
  credentialType?: "messenger" | "messengerAds" | "messengerPublishing"
}) {
  const t = useTranslations()
  const router = useRouter()
  const scope = useCredentialScope()

  const { form, handleSubmitWithAction, resetFormAndAction } =
    useHookFormAction(
      updateMessengerSettingAction.bind(null, scope),
      zodResolver(
        messengerCredentialUpdateSchema.extend({
          credentialType: z
            .enum(["messenger", "messengerAds", "messengerPublishing"])
            .default("messenger"),
        }),
      ),
      {
        actionProps: {
          onSuccess: () => {
            onClose?.()
            // Form đọc `publicConfig` từ server component: không refresh thì
            // mở lại hộp thoại vẫn thấy giá trị cũ (rỗng với các ô vừa
            // lưu).
            router.refresh()
          },
          onError: ({ error }) => {
            if (error.serverError) {
              toast.error(error.serverError)
            }
          },
        },
        formProps: {
          mode: "onChange",
          defaultValues: {
            credentialType,
            clientId: publicConfig?.clientId ?? "",
            version: publicConfig?.version ?? "v27.0",
            verifyToken: publicConfig?.verifyToken ?? "",
            clientSecret: "",
            marketingMessagesConfigId:
              publicConfig?.marketingMessagesConfigId ?? "",
            purpose: publicConfig?.purpose ?? undefined,
          } satisfies MessengerCredentialUpdate & {
            credentialType: "messenger" | "messengerAds" | "messengerPublishing"
          },
        },
      },
    )

  const { execute: executeDelete, isPending: isDeleting } = useAction(
    deleteMessengerSettingsAction.bind(null, scope),
    {
      onSuccess: () => {
        toast.success(t("messages.deletedSuccess", { feature: "Messenger" }))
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
        {credentialType === "messengerPublishing" ? null : (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">
              {t("fields.appPurpose.label")}
            </span>
            <Select
              onValueChange={(value) => {
                const next = String(value);
                form.setValue(
                  "purpose",
                  next === "default"
                    ? undefined
                    : (next as MetaAppPurpose),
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

        <InputField
          label={t("fields.webhookVerifyToken.label")}
          name="verifyToken"
          required
        />

        <InputField
          label={t("fields.apiVersion.label")}
          name="version"
          required
        />

        <InputField
          description={t("fields.marketingMessagesConfigId.description")}
          label={t("fields.marketingMessagesConfigId.label")}
          name="marketingMessagesConfigId"
        />

        <div className="flex items-center justify-between gap-2">
          {publicConfig !== null && (
            <DeleteCredentialDialog
              disabled={form.formState.isSubmitting}
              feature="Messenger"
              isDeleting={isDeleting}
              onConfirm={() => executeDelete({ credentialType })}
            />
          )}
          <div className="ms-auto flex gap-2">
            <Button
              onClick={() => {
                resetFormAndAction()
                onClose?.()
              }}
              type="button"
              variant="outline"
            >
              {t("actions.cancel")}
            </Button>
            <Button
              disabled={
                !form.formState.isValid ||
                form.formState.isSubmitting ||
                isDeleting
              }
              type="submit"
            >
              {form.formState.isSubmitting && (
                <Loader2Icon className="size-4 animate-spin" />
              )}
              {t("actions.save")}
            </Button>
          </div>
        </div>
      </form>
    </Form>
  )
}

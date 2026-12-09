"use client"

import { Button } from "@chatbotx.io/ui/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@chatbotx.io/ui/components/ui/card"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { MailPlusIcon, Trash2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useAction } from "next-safe-action/hooks"
import { useState } from "react"
import { toast } from "sonner"
import {
  addWorkspaceAllowedEmailAction,
  removeWorkspaceAllowedEmailAction,
} from "../actions/workspace-allowed-email.action"

export type AllowedEmailRow = {
  id: string
  email: string
  createdAt: Date | string
}

export function WorkspaceAllowedEmailsCard({
  workspaceId,
  initialEmails,
}: {
  workspaceId: string
  initialEmails: AllowedEmailRow[]
}) {
  const t = useTranslations("workspaceAllowedEmails")
  const router = useRouter()
  const [emailInput, setEmailInput] = useState("")
  const [removingId, setRemovingId] = useState<string | null>(null)

  const { executeAsync: addAllowedEmail, isExecuting: isAdding } = useAction(
    addWorkspaceAllowedEmailAction.bind(null, workspaceId),
    {
      onSuccess: () => {
        setEmailInput("")
        toast.success(t("addedSuccess"))
        router.refresh()
      },
      onError: ({ error }) => {
        if (error.validationErrors) {
          toast.error(t("invalidEmail"))
          return
        }
        toast.error(error.serverError ?? t("invalidEmail"))
      },
    },
  )

  const { executeAsync: removeAllowedEmail } = useAction(
    removeWorkspaceAllowedEmailAction.bind(null, workspaceId),
    {
      onSuccess: () => {
        toast.success(t("removedSuccess"))
        router.refresh()
      },
      onError: ({ error }) => {
        if (error.serverError) {
          toast.error(error.serverError)
        }
      },
      onSettled: () => {
        setRemovingId(null)
      },
    },
  )

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = emailInput.trim()
    if (!trimmed) {
      return
    }
    await addAllowedEmail({ email: trimmed })
  }

  const handleRemove = async (id: string) => {
    setRemovingId(id)
    await removeAllowedEmail({ id })
  }

  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="font-bold text-xl">{t("title")}</CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form className="flex flex-col gap-2 sm:flex-row" onSubmit={handleAdd}>
          <Input
            aria-label={t("emailLabel")}
            className="sm:max-w-sm"
            disabled={isAdding}
            onChange={(e) => setEmailInput(e.target.value)}
            placeholder={t("emailPlaceholder")}
            required
            type="email"
            value={emailInput}
          />
          <Button disabled={isAdding} type="submit">
            <MailPlusIcon className="size-4" />
            {isAdding ? t("adding") : t("add")}
          </Button>
        </form>

        {initialEmails.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("empty")}</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {initialEmails.map((item) => (
              <li
                className="flex items-center justify-between px-3 py-2 text-sm"
                key={item.id}
              >
                <span className="font-medium">{item.email}</span>
                <Button
                  aria-label={t("removeAriaLabel", { email: item.email })}
                  disabled={removingId === item.id}
                  onClick={() => handleRemove(item.id)}
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                >
                  <Trash2Icon className="size-4 text-destructive" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

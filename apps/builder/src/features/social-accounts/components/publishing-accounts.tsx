"use client"

import type { SocialProvider } from "@chatbotx.io/database/partials"
import { useQuery } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { orpc } from "@/lib/orpc/query"
import { ConnectButton } from "./connect-button"
import { SocialLoginRow } from "./social-login-row"

/**
 * The publishing logins of one network and the button that adds another.
 *
 * Every network publishes through a login of its own (its own app), so a
 * workspace can publish to a Page or a profile that is not one of its inboxes.
 * Nothing is shown while the owner has not configured the publishing app and
 * no login exists yet.
 */
export const PublishingAccounts = ({
  canManage,
  connectable,
  provider,
  readOnly,
  title,
  workspaceId,
}: {
  canManage: boolean
  /** The owner configured this network's publishing app. */
  connectable: boolean
  provider: SocialProvider
  readOnly: boolean
  /** The heading of the block; absent when the caller has a heading of its own. */
  title?: string
  workspaceId: string
}) => {
  const t = useTranslations()
  const accounts = useQuery(
    orpc.socialAccountsAPIs.privateListSocialAccountsAPI.queryOptions({
      input: { workspaceId },
    }),
  )
  const logins = (accounts.data?.items ?? []).filter(
    (account) => account.provider === provider,
  )
  if (!connectable && logins.length === 0) {
    return null
  }
  const connectedCount = logins.filter(
    (account) => account.status === "connected",
  ).length

  return (
    <div className="space-y-2">
      {title ? <p className="font-medium text-sm">{title}</p> : null}
      {canManage ? (
        <ConnectButton
          connectable={connectable}
          connectedCount={connectedCount}
          disabled={readOnly}
          label={t("posts.connect.addPublishingAccount")}
          provider={provider}
          variant="outline"
          workspaceId={workspaceId}
        />
      ) : null}
      {logins.length > 0 ? (
        <ul className="space-y-2">
          {logins.map((account) => (
            <SocialLoginRow
              account={account}
              canManage={canManage}
              connectable={connectable}
              key={account.id}
              readOnly={readOnly}
              workspaceId={workspaceId}
            />
          ))}
        </ul>
      ) : null}
    </div>
  )
}

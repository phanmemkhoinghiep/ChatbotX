import { encodeBase64UrlUtf8 } from "@chatbotx.io/utils"
import {
  type ConnectedSocialAccount,
  SOCIAL_PROVIDER_CAPABILITIES,
} from "@chatbotx.io/utils/social-account"
import { DEFAULT_API_VERSION, THREADS_OAUTH_URL } from "../constants"
import {
  exchangeCodeForToken,
  getThreadsProfile,
  refreshAccessToken,
} from "./auth"

/**
 * The publishing connect of a Threads account: its own app (app A2), its own
 * tokens, only the permissions of `SOCIAL_PROVIDER_CAPABILITIES.threads` — the
 * messaging app must not be dragged into `threads_content_publish`.
 *
 * The login is the Threads dialog (`https://threads.com/oauth/authorize`); the
 * code exchange answers a short-lived token, which is exchanged for the
 * long-lived one (`grant_type=th_exchange_token`).
 *
 * Docs:
 * - Authorize: `client_id`, `redirect_uri`, `scope` (comma separated),
 *   `response_type=code`, `state`.
 * - Code exchange `POST /oauth/access_token` (form encoded) and the long-lived
 *   exchange `GET /access_token?grant_type=th_exchange_token`.
 * - The profile behind the token `GET /me?fields=id,username,…`.
 * - Refresh `GET /refresh_access_token?grant_type=th_refresh_token&
 *   access_token=…` — it needs the token itself, not the app's secret.
 */
export type ThreadsPublishingSettings = {
  clientId: string
  clientSecret: string
  version?: string
}

const MILLISECONDS = 1000

/**
 * The OAuth dialog of the publishing app. Only the publishing permissions are
 * asked for: the messaging permissions stay with the inbox app.
 */
export const generateThreadsPublishingAuthUrl = (input: {
  clientId: string
  redirectUrl: string
  stateParams: Record<string, unknown>
}): string => {
  const params = new URLSearchParams({
    client_id: input.clientId,
    redirect_uri: input.redirectUrl,
    response_type: "code",
    scope: SOCIAL_PROVIDER_CAPABILITIES.threads.requiredScopes.join(","),
    state: encodeBase64UrlUtf8(JSON.stringify(input.stateParams)),
  })
  return `${THREADS_OAUTH_URL}/oauth/authorize?${params.toString()}`
}

/**
 * Finishes the Threads publishing connect from Threads' own answers: the one
 * profile the login owns is its destination, and the login's token publishes
 * for it.
 *
 * Threads documents no way to read the granted permissions back, so the ones
 * the app asks for stand in for them.
 */
export const connectThreadsSocialAccount = async (input: {
  callbackUrl: string
  code: string
  settings: ThreadsPublishingSettings
}): Promise<ConnectedSocialAccount> => {
  const { version = DEFAULT_API_VERSION } = input.settings
  const { accessToken, expiresAt } = await exchangeCodeForToken(
    input.settings,
    input.code,
    input.callbackUrl,
  )
  const profile = await getThreadsProfile(accessToken, version)
  return {
    accessToken,
    avatar: null,
    destinations: [
      {
        // The login's own token publishes for its one profile.
        accessToken: null,
        avatar: null,
        externalId: profile.id,
        isActive: true,
        kind: "profile",
        name: profile.name,
        username: profile.username,
      },
    ],
    displayName: profile.name,
    externalAccountId: profile.id,
    grantedScopes: [...SOCIAL_PROVIDER_CAPABILITIES.threads.requiredScopes],
    provider: "threads",
    refreshToken: null,
    tokenExpiresAt: expiresAt ? new Date(expiresAt) : null,
    username: profile.username,
  }
}

/**
 * Renews the login's token. The refresh needs the token itself (Threads
 * documents no refresh token), so an already expired token cannot be renewed.
 */
export const refreshThreadsPublishingToken = async (input: {
  accessToken: string
  version?: string
}): Promise<{ accessToken: string; expiresAt: Date | null }> => {
  const refreshed = await refreshAccessToken({
    accessToken: input.accessToken,
  })
  return {
    accessToken: refreshed.accessToken,
    expiresAt: refreshed.expiresAt
      ? new Date(refreshed.expiresAt)
      : new Date(Date.now() + 60 * 24 * 60 * 60 * MILLISECONDS),
  }
}

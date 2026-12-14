import { encodeBase64UrlUtf8 } from "@chatbotx.io/utils"
import {
  type ConnectedSocialAccount,
  SOCIAL_PROVIDER_CAPABILITIES,
} from "@chatbotx.io/utils/social-account"
import { DEFAULT_API_VERSION } from "../constants"
import { InstagramException } from "../exception"
import {
  exchangeCodeForToken,
  fetchAssignedInstagramAccounts,
  generateAuthUrl,
  verifyUnifiedToken,
} from "./auth"

/**
 * The publishing connect of an Instagram account: its own app (app A2), its
 * own tokens, only the permissions of `SOCIAL_PROVIDER_CAPABILITIES.instagram`.
 *
 * The login is the **Instagram API with Unified Login** flow — the same one
 * the Instagram inbox uses, but with the publishing app: the dialog carries no
 * `scope` (the permissions live in the app's *configuration*), and the code
 * exchange answers a Business Integration System User (BISU) token, which
 * covers every Instagram account assigned to the app.
 *
 * Docs:
 * - Authorize `https://www.facebook.com/dialog/oauth` with `client_id`,
 *   `config_id`, `redirect_uri`, `response_type=code`,
 *   `override_default_response_type=true`.
 * - Code exchange `GET /oauth/access_token?client_id&client_secret&code&
 *   redirect_uri` (the `redirect_uri` must be the one used at authorize time).
 * - The accounts the token covers
 *   `GET /me/assigned_instagram_accounts?fields=id,username`.
 */
export type InstagramPublishingSettings = {
  clientId: string
  clientSecret: string
  configId?: string
  loginUrl?: string
  version?: string
}

/**
 * The OAuth dialog of the publishing app. The permissions are NOT in the URL:
 * they live in the app's configuration (the `config_id`), so the dialog only
 * carries the app and the callback.
 */
export const generateInstagramPublishingAuthUrl = (input: {
  clientId: string
  configId?: string
  loginUrl?: string
  redirectUrl: string
  stateParams: Record<string, unknown>
}): string =>
  generateAuthUrl({
    clientId: input.clientId,
    configId: input.configId,
    loginUrl: input.loginUrl,
    redirectUrl: input.redirectUrl,
    state: encodeBase64UrlUtf8(JSON.stringify(input.stateParams)),
  })

/**
 * Finishes the Instagram publishing connect from Meta's own answers: every
 * Instagram account assigned to the app is a destination of the login, and the
 * BISU token publishes for all of them.
 *
 * The granted permissions are the ones the app asks for: with Unified Login
 * they live in the app's configuration, not in the token's scope list, so
 * there is nothing to read back from the platform.
 */
export const connectInstagramSocialAccount = async (input: {
  callbackUrl: string
  code: string
  settings: InstagramPublishingSettings
}): Promise<ConnectedSocialAccount> => {
  const { version = DEFAULT_API_VERSION } = input.settings
  const { accessToken } = await exchangeCodeForToken(
    input.settings,
    input.code,
    input.callbackUrl,
  )
  const accounts = await fetchAssignedInstagramAccounts({
    accessToken,
    version,
  })
  if (accounts.length === 0) {
    throw new InstagramException(
      "No Instagram account is assigned to this app yet",
    )
  }
  // The order Meta answered in is not stable: the identity of the login is
  // the first account by id, so the same accounts always land on the same row.
  const sorted = [...accounts].sort((first, second) =>
    first.id.localeCompare(second.id),
  )
  const [primary] = sorted
  return {
    accessToken,
    avatar: null,
    destinations: sorted.map((account) => ({
      // The account token publishes for every assigned account.
      accessToken: null,
      avatar: null,
      externalId: account.id,
      isActive: true,
      kind: "profile",
      name: account.name ?? account.username,
      username: account.username,
    })),
    displayName: primary.name ?? primary.username,
    externalAccountId: primary.id,
    grantedScopes: [
      ...SOCIAL_PROVIDER_CAPABILITIES.instagram.requiredScopes,
    ],
    provider: "instagram",
    refreshToken: null,
    // The lifetime of a BISU token is managed by Meta's Business Integration
    // System User Access Token Management, not by a documented expiry.
    tokenExpiresAt: null,
    username: primary.username,
  }
}

/**
 * Proves the BISU token still works: it is usable as long as it still lists
 * the accounts assigned to the app.
 */
export const verifyInstagramPublishingToken = async (input: {
  accessToken: string
  version?: string
}): Promise<{ grantedScopes: string[] | null }> => {
  await verifyUnifiedToken({
    accessToken: input.accessToken,
    version: input.version,
  })
  return { grantedScopes: null }
}

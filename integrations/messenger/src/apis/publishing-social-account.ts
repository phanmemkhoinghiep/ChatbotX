import { buildFacebookDialogUrl } from "@chatbotx.io/sdk"
import { encodeBase64UrlUtf8 } from "@chatbotx.io/utils"
import {
  type ConnectedSocialAccount,
  type ConnectedSocialDestination,
  SOCIAL_PROVIDER_CAPABILITIES,
} from "@chatbotx.io/utils/social-account"
import { DEFAULT_API_VERSION } from "../constants"
import { rescue } from "../exception"
import { facebookGraphClient } from "../lib/http-client"
import {
  debugToken,
  exchangeCodeForToken,
  getFacebookUser,
  getUserPagesForPublishing,
  toAppAccessToken,
} from "./auth"

/**
 * The publishing connect of a Facebook account: its own app (app A2), its own
 * tokens, only the permissions of `SOCIAL_PROVIDER_CAPABILITIES.facebook`.
 *
 * The login is a Facebook Login (`https://www.facebook.com/{version}/dialog/oauth`)
 * that asks for the Page publishing permissions; the answer is a user token
 * whose Pages are the destinations — each Page with its own page token, which
 * is what actually publishes.
 *
 * Docs:
 * - Authorize: `client_id`, `redirect_uri`, `scope` (comma separated),
 *   `response_type=code`, `state`.
 * - Code exchange and the long-lived exchange
 *   (`grant_type=fb_exchange_token`): `GET /oauth/access_token`.
 * - The Pages of the person: `GET /me/accounts?fields=id,name,access_token,tasks`.
 * - The permissions the token carries: `GET /debug_token?input_token=…` with the
 *   app access token (`{app-id}|{app-secret}`) in the Authorization header.
 */
export type FacebookPublishingSettings = {
  clientId: string
  clientSecret: string
  version?: string
}

/** The Page task that lets the person publish as that Page. */
const CREATE_CONTENT_TASK = "CREATE_CONTENT"

const MILLISECONDS = 1000

/**
 * The OAuth dialog of the publishing app. `auth_type=rerequest` asks again for
 * a permission the person declined before (without it Meta silently skips it
 * and returns a token that cannot publish).
 */
export const generateFacebookPublishingAuthUrl = (input: {
  clientId: string
  redirectUrl: string
  stateParams: Record<string, unknown>
  version?: string
}): string =>
  buildFacebookDialogUrl({
    authType: "rerequest",
    clientId: input.clientId,
    callbackUrl: input.redirectUrl,
    scopes: SOCIAL_PROVIDER_CAPABILITIES.facebook.requiredScopes,
    state: encodeBase64UrlUtf8(JSON.stringify(input.stateParams)),
    version: input.version ?? DEFAULT_API_VERSION,
  })

/**
 * Exchanges the short-lived user token for the long-lived one (~60 days).
 * `expires_in` is Meta's own answer; it can be absent, then the token has no
 * fixed expiry.
 */
const exchangeLongLivedToken = async (
  settings: FacebookPublishingSettings,
  shortLivedToken: string,
): Promise<{ accessToken: string; expiresAt: Date | null }> => {
  const { version = DEFAULT_API_VERSION } = settings
  const endpoint = `${version}/oauth/access_token`
  return await rescue(endpoint, async () => {
    const res: { access_token: string; expires_in?: number } =
      await facebookGraphClient.get(endpoint, {
        searchParams: {
          client_id: settings.clientId,
          client_secret: settings.clientSecret,
          fb_exchange_token: shortLivedToken,
          grant_type: "fb_exchange_token",
        },
      })
    return {
      accessToken: res.access_token,
      expiresAt:
        typeof res.expires_in === "number"
          ? new Date(Date.now() + res.expires_in * MILLISECONDS)
          : null,
    }
  })
}

/**
 * The permissions the token carries. Meta answers them for the token that was
 * passed; when it cannot be read the requested ones stand in for it (the
 * publishing app asks for exactly those).
 */
const readGrantedScopes = async (
  settings: FacebookPublishingSettings,
  accessToken: string,
): Promise<string[]> => {
  try {
    const data = await debugToken({
      appAccessToken: toAppAccessToken(settings),
      inputToken: accessToken,
      version: settings.version ?? DEFAULT_API_VERSION,
    })
    return (
      data.scopes ?? [...SOCIAL_PROVIDER_CAPABILITIES.facebook.requiredScopes]
    )
  } catch {
    return [...SOCIAL_PROVIDER_CAPABILITIES.facebook.requiredScopes]
  }
}

/**
 * Finishes the Facebook publishing connect from Meta's own answers: the Pages
 * the person can publish as are the destinations, each with its own page token.
 */
export const connectFacebookSocialAccount = async (input: {
  callbackUrl: string
  code: string
  settings: FacebookPublishingSettings
}): Promise<ConnectedSocialAccount> => {
  const { version = DEFAULT_API_VERSION } = input.settings
  const shortLivedToken = await exchangeCodeForToken(
    input.settings,
    input.code,
    input.callbackUrl,
  )
  const longLived = await exchangeLongLivedToken(
    input.settings,
    shortLivedToken,
  )
  const [user, pages] = await Promise.all([
    getFacebookUser(longLived.accessToken, version),
    getUserPagesForPublishing(longLived.accessToken, version),
  ])
  return {
    accessToken: longLived.accessToken,
    avatar: user.avatarUrl ?? null,
    destinations: pages.map((page) => ({
      // The Page publishes with its own token; without one the Page is listed
      // but cannot publish.
      accessToken: page.access_token ?? null,
      avatar: null,
      externalId: page.id,
      // A Page whose tasks do not include CREATE_CONTENT is one the person may
      // not post as: it stays listed, inactive.
      isActive: !page.tasks || page.tasks.includes(CREATE_CONTENT_TASK),
      kind: "page",
      name: page.name,
      username: null,
    })),
    displayName: user.name,
    externalAccountId: user.id,
    grantedScopes: await readGrantedScopes(
      input.settings,
      longLived.accessToken,
    ),
    provider: "facebook",
    refreshToken: null,
    tokenExpiresAt: longLived.expiresAt,
    username: null,
  }
}

/**
 * Re-lists the Pages of a connected login: the destinations of that login.
 * A Page the platform no longer lists stays as an inactive row, so its history
 * keeps its meaning.
 */
export const getFacebookUserPages = async (
  credentials: { accessToken: string },
): Promise<ConnectedSocialDestination[]> => {
  const pages = await getUserPagesForPublishing(credentials.accessToken)
  return pages.map((page) => ({
    accessToken: page.access_token ?? null,
    avatar: null,
    externalId: page.id,
    isActive: !page.tasks || page.tasks.includes(CREATE_CONTENT_TASK),
    kind: "page",
    name: page.name,
    username: null,
  }))
}

import type { SocialAccountCredentials } from "@chatbotx.io/business"
import { getFacebookUser } from "@chatbotx.io/integration-messenger/apis/auth"
import {
  connectFacebookSocialAccount,
  generateFacebookPublishingAuthUrl,
  getFacebookUserPages,
} from "@chatbotx.io/integration-messenger/apis/publishing-social-account"
import {
  connectInstagramSocialAccount,
  generateInstagramPublishingAuthUrl,
  verifyInstagramPublishingToken,
} from "@chatbotx.io/integration-instagram/apis/publishing-social-account"
import { getThreadsProfile } from "@chatbotx.io/integration-threads/apis/auth"
import {
  connectThreadsSocialAccount,
  generateThreadsPublishingAuthUrl,
  refreshThreadsPublishingToken,
} from "@chatbotx.io/integration-threads/apis/publishing-social-account"
import {
  connectTiktokSocialAccount,
  generateTiktokPublishingAuthUrl,
  getTiktokUserInfo,
  refreshTiktokPublishingToken,
  revokeTiktokPublishingToken,
} from "@chatbotx.io/integration-tiktok/publisher-social-account"
import { ChannelError, ChannelErrorCategory } from "@chatbotx.io/sdk"
import type {
  ConnectedSocialAccount,
  ConnectedSocialDestination,
  SocialProvider,
  SocialPublishingCredentialType,
} from "@chatbotx.io/utils/social-account"

/** A platform app's credentials, as the credential service resolves them. */
export type SocialProviderSettings = {
  clientId: string
  clientSecret: string
  version?: string
}

/** The networks that connect a social account. */
export type SocialAccountProvider = SocialProvider

/** The platform app (`PlatformCredential` type) a network's connect uses. */
export type SocialCredentialType = SocialPublishingCredentialType

export type SocialAccountProviderAdapter = {
  /** The OAuth callback path registered with the platform app. */
  callbackPath: string
  /** Reads the identity, granted permissions and destinations from the platform. */
  connect: (input: {
    callbackUrl: string
    code: string
    settings: SocialProviderSettings
  }) => Promise<ConnectedSocialAccount>
  credentialType: SocialCredentialType
  generateAuthUrl: (input: {
    /** The app's own configuration (the Instagram configuration id and login URL among it). */
    config: Record<string, unknown>
    clientId: string
    redirectUrl: string
    stateParams: Record<string, unknown>
    version?: string
  }) => string
  /** Re-lists the destinations of a connected login; absent where the network has one profile. */
  listDestinations?: (
    credentials: SocialAccountCredentials,
  ) => Promise<ConnectedSocialDestination[]>
  provider: SocialAccountProvider
  /**
   * A new token for another validity period; absent where the token never needs
   * it. A network that rotates the refresh token returns the new one, which
   * replaces the stored one in the same write.
   */
  refreshToken?: (
    credentials: SocialAccountCredentials,
    settings: SocialProviderSettings | null,
  ) => Promise<{
    accessToken: string
    expiresAt: Date | null
    /** The permissions the refresh response reports (TikTok `scope`); absent or `null` when it reports none. */
    grantedScopes?: string[] | null
    refreshToken?: string
  }>
  /** The refresh needs the platform app's client key and secret (resolved by the caller). */
  refreshUsesAppCredentials?: boolean
  /** Revokes the token at the platform on disconnect; best effort. */
  revoke?: (
    credentials: SocialAccountCredentials,
    settings: SocialProviderSettings,
  ) => Promise<void>
  /** The token is revoked, expired or lacks a permission: only a new login fixes it. */
  requiresReconnect: (error: unknown) => boolean
  /** Proves the token still works; returns the granted permissions when the platform reports them. */
  verify: (
    credentials: SocialAccountCredentials,
  ) => Promise<{ grantedScopes: string[] | null }>
}

const reconnectCategory = (error: ChannelError): boolean =>
  error.category === ChannelErrorCategory.AUTH_FAILED ||
  error.category === ChannelErrorCategory.PERMISSION_DENIED

/** One field of the app's configuration, when it is a non-empty string. */
const readOptionalString = (
  config: Record<string, unknown>,
  key: string,
): string | undefined => {
  const value = config[key]
  return typeof value === "string" && value.trim() ? value : undefined
}

/**
 * A Meta answer that says the token is no good: only a new login fixes it.
 *
 * Meta reports it as an HTTP 401/403, or as one of its own error codes —
 * 190 (invalid or expired token), 102 (session expired), 200 (the permission
 * was not granted).
 */
const metaRequiresReconnect = (error: unknown): boolean => {
  if (error instanceof ChannelError) {
    return reconnectCategory(error)
  }
  const source = error as { code?: string | number; httpStatusCode?: number }
  if (source?.httpStatusCode === 401 || source?.httpStatusCode === 403) {
    return true
  }
  return (
    source?.code === 190 ||
    source?.code === "190" ||
    source?.code === 102 ||
    source?.code === "102" ||
    source?.code === 200 ||
    source?.code === "200"
  )
}

/**
 * The networks that publish through a login of their own: every network has
 * its own publishing app, separate from the inbox integration.
 */
export const socialAccountProviders: Record<
  SocialAccountProvider,
  SocialAccountProviderAdapter
> = {
  facebook: {
    callbackPath: "/integrations/messenger/callback",
    connect: ({ callbackUrl, code, settings }) =>
      connectFacebookSocialAccount({ callbackUrl, code, settings }),
    credentialType: "messengerPublishing",
    generateAuthUrl: ({ clientId, redirectUrl, stateParams, version }) =>
      generateFacebookPublishingAuthUrl({
        clientId,
        redirectUrl,
        stateParams,
        version,
      }),
    provider: "facebook",
    // The Pages of the login are listed again when the account is re-synced.
    listDestinations: async (credentials) =>
      await getFacebookUserPages(credentials),
    requiresReconnect: (error) => metaRequiresReconnect(error),
    verify: async (credentials) => {
      await getFacebookUser(credentials.accessToken)
      return { grantedScopes: null }
    },
  },
  instagram: {
    callbackPath: "/integrations/instagram/callback",
    connect: ({ callbackUrl, code, settings }) =>
      connectInstagramSocialAccount({ callbackUrl, code, settings }),
    credentialType: "instagramPublishing",
    generateAuthUrl: ({ clientId, config, redirectUrl, stateParams }) =>
      generateInstagramPublishingAuthUrl({
        clientId,
        configId: readOptionalString(config, "configId"),
        loginUrl: readOptionalString(config, "loginUrl"),
        redirectUrl,
        stateParams,
      }),
    provider: "instagram",
    requiresReconnect: (error) => metaRequiresReconnect(error),
    verify: async (credentials) =>
      await verifyInstagramPublishingToken({
        accessToken: credentials.accessToken,
      }),
  },
  threads: {
    callbackPath: "/integrations/threads/callback",
    connect: ({ callbackUrl, code, settings }) =>
      connectThreadsSocialAccount({ callbackUrl, code, settings }),
    credentialType: "threadsPublishing",
    generateAuthUrl: ({ clientId, redirectUrl, stateParams }) =>
      generateThreadsPublishingAuthUrl({ clientId, redirectUrl, stateParams }),
    provider: "threads",
    refreshToken: async (credentials) => {
      const refreshed = await refreshThreadsPublishingToken({
        accessToken: credentials.accessToken,
      })
      return {
        accessToken: refreshed.accessToken,
        expiresAt: refreshed.expiresAt,
      }
    },
    // The Threads refresh needs the token itself, not the app's secret.
    refreshUsesAppCredentials: false,
    requiresReconnect: (error) => metaRequiresReconnect(error),
    verify: async (credentials) => {
      await getThreadsProfile(credentials.accessToken)
      return { grantedScopes: null }
    },
  },
  tiktok: {
    callbackPath: "/integrations/tiktok/callback",
    connect: ({ callbackUrl, code, settings }) =>
      connectTiktokSocialAccount({ callbackUrl, code, settings }),
    credentialType: "tiktokPublishing",
    generateAuthUrl: generateTiktokPublishingAuthUrl,
    provider: "tiktok",
    refreshToken: async (credentials, settings) => {
      if (!(settings && credentials.refreshToken)) {
        throw new ChannelError(
          "No TikTok refresh token or app credentials to refresh with",
          ChannelErrorCategory.AUTH_FAILED,
        )
      }
      const tokens = await refreshTiktokPublishingToken(
        settings,
        credentials.refreshToken,
      )
      return {
        accessToken: tokens.accessToken,
        expiresAt: tokens.expiresAt,
        // TikTok documents `scope` in the refresh response too.
        grantedScopes: tokens.scopes.length > 0 ? tokens.scopes : null,
        refreshToken: tokens.refreshToken,
      }
    },
    refreshUsesAppCredentials: true,
    requiresReconnect: (error) =>
      error instanceof ChannelError && reconnectCategory(error),
    revoke: (credentials, settings) =>
      revokeTiktokPublishingToken(settings, credentials.accessToken),
    verify: async (credentials) => {
      await getTiktokUserInfo(credentials.accessToken)
      return { grantedScopes: null }
    },
  },
}

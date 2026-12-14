import {
  publishingSourceOfInbox,
  publishingTokenFor,
} from "@chatbotx.io/business"
import { toLogSafeError } from "@chatbotx.io/logger"
import type { AuthStore, AuthValue, Context } from "@chatbotx.io/sdk"
import { logger } from "./logger"

/**
 * The same auth with another access token; anything else stays as it is.
 *
 * The expiry is dropped on purpose: it belongs to the inbox's token, and the
 * SDK would read it as "the token expires soon" and refresh a token of
 * another app with the inbox's app credentials.
 */
const withAccessToken = (auth: AuthValue, accessToken: string): AuthValue =>
  auth.authType === "oauth2"
    ? {
        ...auth,
        tokens: { ...auth.tokens, accessToken, expiresAt: undefined },
      }
    : auth

/**
 * An auth store that never writes back.
 *
 * The publishing token belongs to the publishing login — its own refresh scan
 * renews it, not the inbox's integration row. A channel that refreshes the
 * token it was handed must not store it in the messaging app's row.
 */
const readOnlyAuthStore = (auth: AuthValue): AuthStore<AuthValue> => ({
  load: async () => auth,
  save: async () => {
    // The publishing login owns its token; nothing is written here.
  },
})

/**
 * The context a comment action goes out with: a public reply under a post, a
 * like, a hide.
 *
 * These are publishing actions — they post under a post — so when the
 * workspace connected a publishing app for that page or profile, they go out
 * with ITS token: the messaging app then never needs the comment permissions
 * (`pages_manage_engagement`, `instagram_manage_comments`,
 * `threads_manage_replies`), and every permission it asks for is one App
 * Review of its own.
 *
 * The inbox's own token stays the fallback: a workspace without a publishing
 * login keeps answering with it, exactly as before.
 */
export const withPublishingToken = async (input: {
  ctx: Context<AuthValue>
  /** The integration row of the inbox (`Integration<Channel>`). */
  integrationRow: object
  integrationType: string
  workspaceId: string
}): Promise<Context<AuthValue>> => {
  const source = publishingSourceOfInbox({
    integrationRow: input.integrationRow,
    integrationType: input.integrationType,
  })
  if (!source) {
    return input.ctx
  }
  let token: string | null
  try {
    token = await publishingTokenFor({
      externalId: source.externalId,
      provider: source.provider,
      workspaceId: input.workspaceId,
    })
  } catch (error) {
    // The publishing login is only an improvement: a failure to read it must
    // never keep the reply from going out with the inbox's own token.
    logger.warn(
      { err: toLogSafeError(error), workspaceId: input.workspaceId },
      "publishing token could not be read; the inbox token is used",
    )
    return input.ctx
  }
  if (!token) {
    return input.ctx
  }
  const auth = withAccessToken(input.ctx.auth, token)
  return {
    ...input.ctx,
    auth,
    authStore: readOnlyAuthStore(auth),
  }
}

import type { SocialProvider } from "@chatbotx.io/utils/social-account"
import { socialAccountService } from "./service"

/**
 * The token of the publishing login that covers one page or profile.
 *
 * `null` when the workspace connected no publishing app for it — the caller
 * then keeps the inbox's own token. A login that does not cover THIS page or
 * profile is never used: its token would answer for a different account.
 */
export const publishingTokenFor = async (input: {
  externalId: string
  provider: SocialProvider
  workspaceId: string
}): Promise<string | null> => {
  const accounts = await socialAccountService.list(input.workspaceId)
  const account = accounts.find(
    (candidate) =>
      candidate.provider === input.provider &&
      candidate.status === "connected" &&
      candidate.destinations.some(
        (destination) =>
          destination.externalId === input.externalId && destination.isActive,
      ),
  )
  if (!account) {
    return null
  }
  const credentials = await socialAccountService.getCredentials({
    id: account.id,
    workspaceId: input.workspaceId,
  })
  if (!credentials) {
    return null
  }
  const destination = credentials.destinations.find(
    (candidate) => candidate.externalId === input.externalId,
  )
  // The destination's own token where the platform gave one (a Facebook
  // Page), the login's token otherwise (Instagram, Threads).
  return destination?.accessToken ?? credentials.accessToken
}

import type { SocialProvider } from "@chatbotx.io/utils/social-account"

/**
 * The publishing login that answers for the page or profile an inbox posts as:
 * the network of the inbox and the platform id of that page or profile.
 *
 * Only the networks whose comment actions can go out with a publishing app's
 * token are listed. TikTok is not among them: its publishing app answers with
 * the Content Posting API, which cannot reply to comments, so TikTok's comment
 * reply stays with the inbox.
 */
export const publishingSourceOfInbox = (input: {
  /** The integration row of the inbox (`Integration<Channel>`). */
  integrationRow: object
  integrationType: string
}): { externalId: string; provider: SocialProvider } | null => {
  const text = (value: unknown): string | null =>
    typeof value === "string" && value.trim() ? value : null
  const row = input.integrationRow as Record<string, unknown>
  if (input.integrationType === "messenger") {
    // A Facebook Page inbox: the Page is the destination.
    const externalId = text(row.pageId)
    return externalId ? { externalId, provider: "facebook" } : null
  }
  if (
    input.integrationType === "instagram" ||
    input.integrationType === "instagramFacebook"
  ) {
    // Instagram (Unified and via Facebook): the professional account is the
    // destination — the same id the publishing login lists.
    const externalId = text(row.igId)
    return externalId ? { externalId, provider: "instagram" } : null
  }
  if (input.integrationType === "threads") {
    const externalId = text(row.threadsUserId)
    return externalId ? { externalId, provider: "threads" } : null
  }
  return null
}

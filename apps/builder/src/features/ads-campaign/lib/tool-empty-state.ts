import type { MessagingAdChannel } from "@chatbotx.io/database/partials"
import type { MessagingAdsToolIntegration } from "../queries/tool-integrations"

export type MessagingAdsToolEmptyStateConfig = {
  /** `null` when the state reuses a single explanation paragraph instead
   * of a title + description pair (mirrors the source copy's own shape). */
  titleKey: string | null
  descriptionKey: string
  /** `null` when the state has no action to offer — the explanation is the whole message. */
  ctaKey: string | null
  href: ((workspaceId: string) => string) | null
}

/** Generic "nothing connected on this channel yet" state, channel-agnostic. */
export const NO_INTEGRATIONS_EMPTY_STATE: MessagingAdsToolEmptyStateConfig = {
  titleKey: "clickToMessageAds.empty.title",
  descriptionKey: "clickToMessageAds.empty.description",
  ctaKey: "clickToMessageAds.empty.cta",
  href: (workspaceId) => `/space/${workspaceId}/settings/channels`,
}

/**
 * Per-channel state for "integrations exist but none can host the box"
 * (`hasUnsupportedIntegrations` from `listMessagingAdsToolIntegrations`).
 * Channel facts live here, not in the view: a channel with no entry simply
 * never reports unsupported integrations, so the resolver falls back to the
 * generic state without a channel branch.
 */
export const UNSUPPORTED_INTEGRATIONS_EMPTY_STATE: Partial<
  Record<MessagingAdChannel, MessagingAdsToolEmptyStateConfig>
> = {
  instagram: {
    // No separate title — mirrors `instagram-capi-tab.tsx`'s unsupported
    // block (a single explanation paragraph), reusing the exact copy already
    // shown there for the identical condition (every Instagram integration
    // connected via Instagram's own login instead of Facebook).
    //
    // No CTA: a Click to Message box needs the Facebook-login flavour, and
    // the product standardised on Instagram's own login — so there is no
    // connect left to offer here, and a button that sent the person off to
    // a flavour the app cannot complete was a dead end.
    titleKey: null,
    descriptionKey: "metaConversions.unsupportedExplanation",
    ctaKey: null,
    href: null,
  },
}

/**
 * Which empty state (if any) the tool page should render for a channel.
 * `null` means the channel has at least one eligible integration, so the
 * filter + box render instead. A channel-specific "unsupported" state takes
 * priority over the generic one when the channel reported unsupported
 * integrations AND defines such a state — pure, so it is unit-tested
 * without rendering (`__tests__/messaging-ads-tool-empty-state.test.ts`).
 */
export function resolveMessagingAdsToolEmptyState(input: {
  channel: MessagingAdChannel
  integrations: MessagingAdsToolIntegration[]
  hasUnsupportedIntegrations: boolean
}): MessagingAdsToolEmptyStateConfig | null {
  if (input.integrations.length > 0) {
    return null
  }
  const unsupportedState = input.hasUnsupportedIntegrations
    ? UNSUPPORTED_INTEGRATIONS_EMPTY_STATE[input.channel]
    : undefined
  return unsupportedState ?? NO_INTEGRATIONS_EMPTY_STATE
}

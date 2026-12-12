import { toChannelType } from "@chatbotx.io/connections"
import type {
  ChannelType,
  IntegrationType,
} from "@chatbotx.io/database/partials"
import { isSessionOAuthProvider } from "./assert-link-provider"

/**
 * Candidate OAuth providers a link can be issued for, in display order.
 *
 * Both Instagram login flavours are offered: `instagram` (Instagram's own
 * login — no Facebook Page needed) and `instagramFacebook` (signed in through
 * Facebook — the only flavour that can host a Conversions API box, so it
 * stays available). A link for either flavour is only issued when that
 * flavour's platform credential is configured (`assertConnectLinkProvider`).
 */
const LINK_CANDIDATES: IntegrationType[] = [
  "instagram",
  "instagramFacebook",
  "tiktok",
  "messenger",
  "threads",
  "zalo",
]

/** The providers worth offering in Settings: session OAuth and visible to the tenant. */
export const connectLinkProviders = (
  visibleChannels: readonly ChannelType[],
): IntegrationType[] =>
  LINK_CANDIDATES.filter(
    (provider) =>
      isSessionOAuthProvider(provider) &&
      visibleChannels.includes(toChannelType(provider)),
  )

import { toChannelType } from "@chatbotx.io/connections"
import type {
  ChannelType,
  IntegrationType,
} from "@chatbotx.io/database/partials"
import { isSessionOAuthProvider } from "./assert-link-provider"

/**
 * Candidate OAuth providers a link can be issued for, in display order.
 *
 * `instagramFacebook` (Instagram signed in through Facebook) is deliberately
 * absent: the product standardises on Instagram's own login
 * (`instagram`), which needs no Facebook Page and no second Meta app — so a
 * link for the Facebook flavour would hand out a connect the workspace
 * cannot complete.
 */
const LINK_CANDIDATES: IntegrationType[] = [
  "instagram",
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

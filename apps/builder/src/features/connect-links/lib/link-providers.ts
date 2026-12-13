import { toChannelType } from "@chatbotx.io/connections"
import type {
  ChannelType,
  IntegrationType,
} from "@chatbotx.io/database/partials"
import { isSessionOAuthProvider } from "./assert-link-provider"

/**
 * Candidate OAuth providers a link can be issued for, in display order.
 *
 * `instagram` = luồng đăng nhập Instagram trực tiếp (Unified Login — không
 * cần Facebook Page). Luồng đăng nhập qua Facebook đã bị gỡ cùng provider
 * của nó, nên không còn mục nào cho nó ở đây.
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

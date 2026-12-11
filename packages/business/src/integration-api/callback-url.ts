import { assertPublicUrl } from "../net/ssrf-guard"

const DEFAULT_HTTP_PROTOCOLS = new Set(["http:", "https:"])

function parseAllowlistEntries(rawAllowlist: string | undefined): URL[] {
  if (!rawAllowlist) {
    return []
  }

  const parsedEntries: URL[] = []
  for (const rawEntry of rawAllowlist.split(",")) {
    const trimmed = rawEntry.trim()
    if (!trimmed) {
      continue
    }
    try {
      const url = new URL(trimmed)
      if (DEFAULT_HTTP_PROTOCOLS.has(url.protocol)) {
        parsedEntries.push(url)
      }
    } catch {
      // Ignore malformed entries rather than breaking all callback deliveries.
    }
  }
  return parsedEntries
}

/**
 * Checks whether `candidateUrl` matches a trusted internal callback origin
 * configured in `API_CHANNEL_INTERNAL_CALLBACK_ALLOWLIST` (for example local
 * Docker n8n instances running alongside ChatbotX).
 */
export function isAllowedInternalApiCallbackUrl(
  rawUrl: string,
  rawAllowlist = process.env.API_CHANNEL_INTERNAL_CALLBACK_ALLOWLIST,
): boolean {
  let candidate: URL
  try {
    candidate = new URL(rawUrl)
  } catch {
    return false
  }

  if (!DEFAULT_HTTP_PROTOCOLS.has(candidate.protocol)) {
    return false
  }

  const allowlist = parseAllowlistEntries(rawAllowlist)
  for (const allowed of allowlist) {
    if (candidate.origin !== allowed.origin) {
      continue
    }
    // If allowlist includes a path prefix (other than root `/`), enforce it.
    if (allowed.pathname && allowed.pathname !== "/") {
      const normalizedPrefix = allowed.pathname.endsWith("/")
        ? allowed.pathname
        : `${allowed.pathname}/`
      if (
        candidate.pathname !== allowed.pathname &&
        !candidate.pathname.startsWith(normalizedPrefix)
      ) {
        continue
      }
    }
    return true
  }
  return false
}

/**
 * Validates an API channel callback URL at both configuration and send time.
 * Allows explicitly allowlisted internal service origins (e.g. local n8n over
 * Docker bridge network) and enforces `assertPublicUrl` SSRF checks otherwise.
 */
export async function assertApiCallbackUrl(
  rawUrl: string,
  context = "API channel callback URL",
  rawAllowlist = process.env.API_CHANNEL_INTERNAL_CALLBACK_ALLOWLIST,
): Promise<void> {
  if (isAllowedInternalApiCallbackUrl(rawUrl, rawAllowlist)) {
    return
  }
  await assertPublicUrl(rawUrl, context)
}

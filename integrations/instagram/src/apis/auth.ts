import {
  INSTAGRAM_BUSINESS_SCOPES,
  INSTAGRAM_ENABLE_FB_LOGIN,
  INSTAGRAM_FORCE_REAUTH,
} from "../constants"
import { InstagramException, rescue } from "../exception"
import {
  instagramBusinessClient,
  instagramOAuthClient,
} from "../lib/http-client"
import { logger } from "../lib/logger"

export const INSTAGRAM_OAUTH_AUTHORIZE_URL =
  "https://www.instagram.com/oauth/authorize"

/**
 * Meta's Instagram Graph API reports `account_type` as `"Business"` or
 * `"Media_Creator"` (Instagram API with Instagram Login reference) — and it
 * spelled the Creator value `"CREATOR"` before renaming it. Comparing the raw
 * string against one fixed uppercase list therefore rejected every real
 * account: a Business account came back as `"Business"`, matched nothing, and
 * the connect died with "not a supported Business/Creator account" for an
 * account Meta itself calls a Business account. Compare on a normalised form
 * instead, and accept the field being absent (Business Login only ever lists
 * professional accounts, so a missing field is "not reported", not "personal").
 */
const SUPPORTED_ACCOUNT_TYPES = new Set([
  "business",
  "creator",
  "mediacreator",
])

const normaliseAccountType = (value: string | undefined): string =>
  (value ?? "").toLowerCase().replace(/[^a-z]/g, "")

const isSupportedAccountType = (value: string | undefined): boolean => {
  const normalised = normaliseAccountType(value)
  if (!normalised) {
    // Meta did not report the field — the Business Login consent screen only
    // offers professional accounts, so this is not evidence of a personal one.
    return true
  }
  return SUPPORTED_ACCOUNT_TYPES.has(normalised)
}

export type InstagramAccount = {
  /** App-scoped id of the person who authorized (`/me.id`). Not a Graph node for the account. */
  id: string
  name: string
  username: string
  /** Instagram-scoped account id (`/me.user_id`) — the id every Instagram Graph path takes. */
  userId: string
  profile_picture_url?: string
  accessToken: string
}

export function generateAuthUrl({
  clientId,
  redirectUrl,
  stateParams,
}: {
  clientId: string
  version?: string
  redirectUrl: string
  stateParams?: Record<string, unknown>
}): string {
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUrl,
    response_type: "code",
    state: Buffer.from(JSON.stringify(stateParams ?? {})).toString("base64"),
    scope: INSTAGRAM_BUSINESS_SCOPES.join(","),
    force_reauth: INSTAGRAM_FORCE_REAUTH,
    enable_fb_login: INSTAGRAM_ENABLE_FB_LOGIN,
  })
  return `${INSTAGRAM_OAUTH_AUTHORIZE_URL}?${params.toString()}`
}

export type InstagramCodeExchange = {
  accessToken: string
  /** Permissions the Business Login token exchange reports; null when absent. */
  grantedScopes: string[] | null
  userId: string
}

type RawCodeExchangeEntry = {
  access_token: string
  permissions?: string | string[]
  user_id: string | number
}

const parsePermissions = (
  permissions: string | string[] | undefined,
): string[] | null => {
  if (permissions === undefined) {
    return null
  }
  const list =
    typeof permissions === "string" ? permissions.split(",") : permissions
  const scopes = list.map((scope) => scope.trim()).filter(Boolean)
  return scopes.length > 0 ? scopes : null
}

/**
 * The code exchange answers either with `{ data: [{ access_token, user_id,
 * permissions }] }` (documented) or with the same fields at the top level;
 * `permissions` is a comma-separated string or an array.
 */
export const readCodeExchange = (response: {
  data?: RawCodeExchangeEntry[]
  access_token?: string
  permissions?: string | string[]
  user_id?: string | number
}): InstagramCodeExchange => {
  const entry: Partial<RawCodeExchangeEntry> = response.data?.[0] ?? response
  if (!(entry.access_token && entry.user_id)) {
    throw new Error("Instagram code exchange returned no access token")
  }
  return {
    accessToken: entry.access_token,
    grantedScopes: parsePermissions(entry.permissions),
    userId: String(entry.user_id),
  }
}

// Step 1: exchange authorization code → short-lived user access token + user ID
// (+ the permissions the user granted, when the platform reports them)
export function exchangeCodeForToken(
  settings: { clientId: string; clientSecret: string; version?: string },
  code: string,
  redirectUrl: string,
): Promise<InstagramCodeExchange> {
  const endpoint = "oauth/access_token"

  return rescue(endpoint, async () => {
    const exchanged = readCodeExchange(
      await instagramOAuthClient.post(endpoint, {
        body: new URLSearchParams({
          client_id: settings.clientId,
          client_secret: settings.clientSecret,
          redirect_uri: redirectUrl,
          code,
          grant_type: "authorization_code",
        }),
      }),
    )
    const longLivedToken = await exchangeLongLivedToken(
      {
        clientId: settings.clientId,
        clientSecret: settings.clientSecret,
        version: settings.version,
      },
      exchanged.accessToken,
    )
    return { ...exchanged, accessToken: longLivedToken }
  })
}

export const exchangeLongLivedToken = (
  settings: {
    clientId: string
    clientSecret: string
    version?: string
  },
  accessToken: string,
): Promise<string> => {
  const endpoint = "access_token"

  return rescue(endpoint, async () => {
    const res: { access_token: string; expires_in: number } =
      await instagramBusinessClient.get(endpoint, {
        searchParams: {
          grant_type: "ig_exchange_token",
          client_secret: settings.clientSecret,
          access_token: accessToken,
        },
      })

    return res.access_token
  })
}

/**
 * App access token dạng `{app-id}|{app-secret}` — dùng để gọi Graph API mà
 * không cần user token.
 */
const appAccessToken = (settings: {
  clientId: string
  clientSecret: string
}): string => `${settings.clientId}|${settings.clientSecret}`;

/**
 * Kiểm tra app Meta đã bật **Instagram API with Instagram Login** chưa.
 *
 * `graph.instagram.com` chỉ phục vụ app có sản phẩm Instagram: một app chỉ
 * bật Facebook/Messenger sẽ bị Meta từ chối ở chính host này, và trang đăng
 * nhập của Meta hiện lỗi *"Invalid platform app"* — người dùng điền hết
 * thông tin rồi mới thấy lỗi, không biết nguyên nhân.
 *
 * Gọi thử `/me` bằng app access token **trước khi** đưa người dùng sang
 * màn hình đăng nhập để báo ngay trong CRM.
 *
 * Chỉ chặn khi Meta trả đúng lỗi trên; mọi kết quả khác (kể cả lỗi khác)
 * đều để connect tiếp tục — một lệnh dò không được chặn nhầm.
 */
export const checkInstagramLoginApp = async (settings: {
  clientId: string
  clientSecret: string
  version?: string
}): Promise<{ supported: true } | { supported: false; reason: string }> => {
  const { version = DEFAULT_API_VERSION } = settings

  try {
    await instagramBusinessClient.get("me", {
      searchParams: {
        fields: "id",
        access_token: appAccessToken(settings),
      },
    })
    return { supported: true }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error)

    if (/invalid platform app/i.test(message)) {
      return { supported: false, reason: message }
    }

    return { supported: true }
  }
}

export async function fetchInstagramAccount(
  userAccessToken: string,
): Promise<InstagramAccount | null> {
  const endpoint = "me"

  const res = await rescue(endpoint, async () =>
    instagramBusinessClient.get<{
      id: string
      username: string
      user_id: string
      name?: string
      profile_picture_url?: string
      account_type?: string
    }>(endpoint, {
      searchParams: {
        fields: "id,user_id,username,name,profile_picture_url,account_type",
        access_token: userAccessToken,
      },
    }),
  )

  if (!isSupportedAccountType(res.account_type)) {
    logger.warn(
      { account_type: res.account_type },
      `Instagram account is not one of the supported account types: ${[...SUPPORTED_ACCOUNT_TYPES].join(", ")}`,
    )
    return null
  }

  return {
    // `id` is **app-scoped** (the person who authorized) and `user_id` is
    // the **Instagram-scoped** account id — Meta's migration guide: "This id
    // is the same value as the `user_id` field that `GET /me` returns in the
    // Instagram API with Instagram Login. It is not that response's `id`
    // field." The Instagram Graph API paths (`/{ig-user-id}/messages`,
    // `/{ig-user-id}/subscribed_apps`) take the latter.
    id: res.id,
    name: res.name ?? res.username,
    username: res.username,
    profile_picture_url: res.profile_picture_url,
    userId: res.user_id,
    accessToken: userAccessToken,
  }
}

/**
 * Legacy callers treat an unavailable account as a cancelled or unsupported
 * connect flow. Connection verification uses `fetchInstagramAccount` so it
 * can retain Graph error details for revocation detection.
 */
export const getInstagramAccount = async (
  userAccessToken: string,
): Promise<InstagramAccount | null> => {
  try {
    return await fetchInstagramAccount(userAccessToken)
  } catch (error) {
    if (error instanceof InstagramException) {
      logger.warn(
        { err: error },
        "Failed to fetch Instagram account during connect",
      )
      return null
    }
    throw error
  }
}

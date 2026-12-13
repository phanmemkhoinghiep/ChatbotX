import {
  API_URL,
  DEFAULT_API_VERSION,
  FACEBOOK_DIALOG_BASE,
} from "../constants"
import { InstagramException, rescue } from "../exception"
import { instagramBusinessClient } from "../lib/http-client"
import { logger } from "../lib/logger"

/**
 * URL authorize của luồng **Instagram API with Unified Login**.
 *
 * Meta (get-started, Unified Login): `https://www.facebook.com/dialog/oauth`
 * với `client_id`, `config_id` (configuration đã tạo trong App Dashboard),
 * `redirect_uri`, `response_type=code`; `display=popup` và `prompt=login` là
 * tuỳ chọn — `prompt=login` cho người dùng chọn đăng nhập bằng **Instagram
 * hoặc Facebook** (đó chính là "đăng nhập độc lập", không cần Facebook Page).
 *
 * Không có tham số `scope`: quyền nằm trong configuration, không nằm trong
 * URL authorize.
 */
export const INSTAGRAM_OAUTH_AUTHORIZE_URL = `${FACEBOOK_DIALOG_BASE}/dialog/oauth`

export type InstagramAccount = {
  /** Instagram professional account id — giá trị này dùng trong mọi path API. */
  id: string
  username: string
  name?: string
  profile_picture_url?: string
}

export type InstagramCodeExchange = {
  accessToken: string
  /** Các quyền token mang; null khi Meta không báo. */
  grantedScopes: string[] | null
}

/**
 * App access token dạng `{app-id}|{app-secret}` — dùng để gọi Graph API mà
 * không cần user token.
 */
const appAccessToken = (settings: {
  clientId: string
  clientSecret: string
}): string => `${settings.clientId}|${settings.clientSecret}`;

export function generateAuthUrl({
  clientId,
  configId,
  loginUrl,
  redirectUrl,
  state,
  stateParams,
}: {
  clientId: string
  /** Id của configuration "API setup with Unified login" trong App Dashboard. */
  configId?: string
  /**
   * Login URL do Meta sinh sẵn (mục "Login URL" trong App Dashboard). Khi có,
   * dùng đúng URL đó — kể cả các tham số Meta mới thêm sau này.
   */
  loginUrl?: string
  version?: string
  redirectUrl: string
  /**
   * `state` dạng thô (token opaque của phiên kết nối) — dùng nguyên văn.
   * Khi không có, `stateParams` được mã hoá base64 như các luồng cũ.
   */
  state?: string
  stateParams?: Record<string, unknown>
}): string {
  const stateValue =
    state ??
    Buffer.from(JSON.stringify(stateParams ?? {})).toString("base64")

  // URL do Meta sinh: giữ nguyên mọi tham số Meta đưa vào, chỉ ghi đè
  // `state` (nonce của phiên — URL Meta có placeholder `<STATE>`) và
  // `redirect_uri` (callback Instagram của workspace, không phải URL mẫu
  // Meta mặc định trong ví dụ).
  if (loginUrl?.trim()) {
    const url = new URL(loginUrl.trim())
    url.searchParams.set("state", stateValue)
    url.searchParams.set("redirect_uri", redirectUrl)
    return url.toString()
  }

  const params = new URLSearchParams({
    client_id: clientId,
    config_id: configId ?? "",
    redirect_uri: redirectUrl,
    response_type: "code",
    // Meta tự sinh Login URL kèm tham số này: nó bắt buộc Meta dùng
    // `response_type` trong URL thay vì mặc định của configuration. Thiếu nó,
    // Meta có thể trả về kiểu khác `code` và việc đổi token sẽ hỏng.
    override_default_response_type: "true",
    display: "popup",
    prompt: "login",
    state: stateValue,
  })
  return `${INSTAGRAM_OAUTH_AUTHORIZE_URL}?${params.toString()}`
}

/**
 * Đổi mã authorize của Unified Login lấy token.
 *
 * Meta (get-started, Unified Login):
 * `GET https://graph.facebook.com/v27.0/oauth/access_token?client_id&client_secret&code`
 * — trả về **Business Integration System User (BISU) access token**: token thuộc
 * business portfolio của khách hàng, không thuộc người đang đăng nhập, nên
 * vẫn dùng được sau khi nhân viên rời công ty.
 */
export async function exchangeCodeForToken(
  settings: { clientId: string; clientSecret: string; version?: string },
  code: string,
  /**
   * `redirect_uri` đã dùng lúc mở màn hình đăng nhập — Meta so khớp
   * **chính xác** giá trị này khi đổi code, không có nó thì Meta trả
   * `(#100 - 36008) Error validating verification code`.
   */
  redirectUrl?: string,
): Promise<InstagramCodeExchange> {
  const { version = DEFAULT_API_VERSION } = settings
  const endpoint = `${version}/oauth/access_token`

  const res = await rescue(endpoint, () =>
    instagramBusinessClient.get<{ access_token?: string }>(endpoint, {
      searchParams: {
        client_id: settings.clientId,
        client_secret: settings.clientSecret,
        code,
        ...(redirectUrl ? { redirect_uri: redirectUrl } : {}),
      },
    }),
  )

  if (!res.access_token) {
    throw new InstagramException(
      "Instagram authorization returned no access token",
    )
  }

  return {
    accessToken: res.access_token,
    grantedScopes: await fetchGrantedScopes(settings),
  }
}

/**
 * Quyền mà token mang, đọc từ `debug_token` (app access token làm app access
 * token). Trả null khi không đọc được — quyền chỉ dùng để ghi nhận trạng
 * thái publish, thiếu nó không chặn connect.
 */
async function fetchGrantedScopes(settings: {
  clientId: string
  clientSecret: string
  version?: string
}): Promise<string[] | null> {
  const { version = DEFAULT_API_VERSION } = settings
  const endpoint = `${version}/debug_token`

  try {
    const res = await rescue(endpoint, () =>
      instagramBusinessClient.get<{ data?: { scopes?: string[] } }>(endpoint, {
        headers: { Authorization: `Bearer ${appAccessToken(settings)}` },
        // App access token cua chinh app -> doc duoc quyen ma app dang co.
        searchParams: { input_token: appAccessToken(settings) },
      }),
    )
    return res.data?.scopes ?? null
  } catch (error) {
    logger.debug({ err: error }, "Could not read granted scopes for Instagram")
    return null
  }
}

/**
 * Tài khoản Instagram được giao cho ứng dụng (business portfolio).
 *
 * Meta (get-started, Unified Login):
 * `GET https://graph.facebook.com/v27.0/me/assigned_instagram_accounts`
 * với `fields=id,username`; `id` là **Instagram professional account ID** dùng
 * trong đường dẫn API. Một token có thể phủ nhiều tài khoản.
 */
export async function fetchAssignedInstagramAccounts(props: {
  accessToken: string
  version?: string
}): Promise<InstagramAccount[]> {
  const { version = DEFAULT_API_VERSION } = props
  const endpoint = `${version}/me/assigned_instagram_accounts`

  const res = await rescue(endpoint, () =>
    instagramBusinessClient.get<{ data?: InstagramAccount[] }>(endpoint, {
      searchParams: {
        fields: "id,username",
        access_token: props.accessToken,
      },
    }),
  )

  return res.data ?? []
}

/**
 * Thông tin một tài khoản Instagram (tên hiển thị, ảnh đại diện).
 *
 * `GET /{instagram-account-id}?fields=id,username,name,profile_picture_url`
 */
export async function fetchInstagramAccountById(props: {
  igId: string
  accessToken: string
  version?: string
}): Promise<InstagramAccount | null> {
  const { version = DEFAULT_API_VERSION } = props
  const endpoint = `${version}/${props.igId}`

  const res = await rescue(endpoint, () =>
    instagramBusinessClient.get<{
      id: string
      username?: string
      name?: string
      profile_picture_url?: string
    }>(endpoint, {
      searchParams: {
        fields: "id,username,name,profile_picture_url",
        access_token: props.accessToken,
      },
    }),
  )

  if (!res.id) {
    return null
  }

  return {
    id: res.id,
    username: res.username ?? "",
    name: res.name,
    profile_picture_url: res.profile_picture_url,
  }
}

/**
 * Kiểm tra app Meta đã bật sản phẩm Instagram chưa, **trước** khi đưa
 * người dùng sang màn hình đăng nhập.
 *
 * Ở luồng Unified Login, app phải có "Manage messaging & content on
 * Instagram" với một configuration "API setup with Unified login"; app chỉ
 * có Facebook/Messenger sẽ bị Meta từ chối ở chính host `graph.facebook.com`
 * với thông điệp *"Invalid platform app"* — người dùng điền hết thông tin
 * mới thấy lỗi, không biết nguyên nhân.
 *
 * Hai điều kiện được kiểm:
 *  1. Credential phải có `configId` — không có thì Meta không biết cấu hình
 *     nào để hiển thị.
 *  2. App access token phải gọi được `assigned_instagram_accounts` (chỉ app
 *     đã bật sản phẩm Instagram mới trả lời được; app khác trả lỗi).
 *
 * Chỉ chặn khi Meta trả đúng lỗi trên; mọi kết quả khác đều để connect tiếp
 * tục — một lệnh dò không được chặn nhầm.
 */
export const checkInstagramLoginApp = async (settings: {
  clientId: string
  clientSecret: string
  configId?: string
  loginUrl?: string
  version?: string
}): Promise<{ supported: true } | { supported: false; reason: string }> => {
  // Đã dán Login URL của Meta → URL đó đã chứa `config_id`, không cần
  // khai báo riêng.
  if (!settings.configId?.trim() && !settings.loginUrl?.trim()) {
    return {
      supported: false,
      reason:
        "Thiếu config_id của configuration \"API setup with Unified login\" trong App Dashboard.",
    }
  }

  const { version = DEFAULT_API_VERSION } = settings

  try {
    // `debug_token` là lệnh app access token hợp lệ (đọc quyền của token);
    // `/me/assigned_instagram_accounts` thì không — app token không được
    // dùng cho endpoint đó (Meta trả `(#2500) An active access token must be
    // used`), nên probe bằng lệnh đó sẽ báo động giả.
    const res = await instagramBusinessClient.get<{
      data?: { scopes?: string[] }
    }>(`${version}/debug_token`, {
      headers: { Authorization: `Bearer ${appAccessToken(settings)}` },
      // `input_token` phải là một token hợp lệ: app access token của chính app
      // cho ta đọc được quyền mà app đang có.
      searchParams: { input_token: appAccessToken(settings) },
    })
    const scopes = res.data?.scopes ?? []
    if (!scopes.some((scope) => scope.startsWith("instagram_"))) {
      return {
        supported: false,
        reason:
          "App chưa có quyền Instagram (cần bật sản phẩm Instagram trong App Dashboard).",
      }
    }
    return { supported: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)

    if (/invalid platform app/i.test(message)) {
      return { supported: false, reason: message }
    }

    return { supported: true }
  }
}

/**
 * Kiểm tra BISU token còn dùng được (token thuộc business portfolio, không
 * refresh được bằng `fb_exchange_token` — vòng đời của nó do Business
 * Integration System User Access Token Management API quản lý).
 *
 * Hết hạn hoặc bị thu hồi → ném lỗi để platform đánh dấu kênh cần kết nối
 * lại, thay vì âm thầm giữ một token chết.
 */
export const verifyUnifiedToken = async (props: {
  accessToken: string
  version?: string
}): Promise<boolean> => {
  const { version = DEFAULT_API_VERSION } = props
  const endpoint = `${version}/me/assigned_instagram_accounts`

  try {
    await instagramBusinessClient.get(endpoint, {
      searchParams: { fields: "id", access_token: props.accessToken },
    })
    return true
  } catch (error) {
    logger.warn({ err: error }, "Instagram unified token is no longer usable")
    return false
  }
}

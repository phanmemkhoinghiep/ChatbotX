export const MAX_BUTTONS = 3

/**
 * Host Graph API của luồng **Instagram API with Unified Login**.
 *
 * Meta khuyến nghị Unified Login cho tích hợp mới: đây là setup duy nhất
 * còn được thêm tính năng mới ("API setup with Facebook login still works,
 * but it's now legacy").
 * https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login
 *
 * Lưu ý: với BISU token, `/me` là **system user của business portfolio**,
 * không phải tài khoản Instagram — mọi đường dẫn phải ghi rõ
 * `{instagram-account-id}`.
 */
export const API_URL = "https://graph.facebook.com"

/** Dialog OAuth của Meta — điểm khởi động của luồng Unified Login. */
export const FACEBOOK_DIALOG_BASE = "https://www.facebook.com"

export const DEFAULT_API_VERSION = "v27.0"

/**
 * Quyền của một configuration "API setup with Unified login".
 *
 * Trong Unified Login, quyền **không** gửi kèm URL authorize — chúng được
 * khai báo trong configuration trên Meta for Developers và quyền thực tế của
 * token là do configuration đó quyết định. Danh sách này giữ để đối chiếu
 * khi cấu hình (và để nhắc admin trong form credential).
 *
 * Meta (get-started, Unified Login): `instagram_basic` + `instagram_manage_messages`
 * là bắt buộc; `instagram_manage_comments`, `instagram_content_publish`,
 * `ads_management`, `ads_read` được yêu cầu kèm; `instagram_manage_insights`
 * và `instagram_manage_events` là tuỳ chọn.
 */
export const INSTAGRAM_UNIFIED_SCOPES = [
  "instagram_basic",
  "instagram_manage_messages",
  "instagram_manage_comments",
  "instagram_content_publish",
  "ads_management",
  "ads_read",
]

/** Quyền tối thiểu để gửi/nhận tin — dùng để nhắc khi cấu hình. */
export const INSTAGRAM_UNIFIED_REQUIRED_SCOPES = [
  "instagram_basic",
  "instagram_manage_messages",
]

export const FACEBOOK_GRAPH_API_URL = "https://graph.facebook.com"

/** Graph version used when publishing through the Facebook Login flavour. */
export const FACEBOOK_GRAPH_API_VERSION = "v27.0"

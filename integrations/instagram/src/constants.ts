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

export const FACEBOOK_GRAPH_API_URL = "https://graph.facebook.com"

/** Graph version used when publishing through the Facebook Login flavour. */
export const FACEBOOK_GRAPH_API_VERSION = "v27.0"

export const MAX_BUTTONS = 3

export const API_URL = "https://graph.instagram.com"

export const INSTAGRAM_OAUTH_URL = "https://api.instagram.com"

export const DEFAULT_API_VERSION = "v27.0"

export const INSTAGRAM_BUSINESS_SCOPES = [
  "instagram_business_basic",
  "instagram_business_manage_messages",
  "instagram_business_manage_comments",
  "instagram_business_content_publish",
]

/**
 * `force_reauth` for Business Login: Instagram asks for the professional
 * account's credentials even when the browser or app is already signed in.
 * Meta added it to fix a broken login and recommends it when users connect
 * on mobile (Instagram Platform changelog, June 14, 2025):
 * https://developers.facebook.com/documentation/instagram-platform/changelog/
 * It also stops a signed-in account from being picked silently when the user
 * meant to connect another one.
 */
export const INSTAGRAM_FORCE_REAUTH = "true"

/**
 * Keeps the authorization screen Instagram-only.
 *
 * Meta's Business Login screen otherwise offers "Log in with Facebook" as a
 * second way in, and that path mints a **Facebook** identity: the code is
 * then exchanged against `api.instagram.com`, which answers with an
 * Instagram-platform error for a Facebook grant — the connect dies on
 * "wrong platform" even though the person logged in with the right account.
 * `enable_fb_login=0` removes that option, so the grant is an Instagram
 * identity from the start.
 *
 * Reference: Meta for Developers — "Business Login for Instagram"
 * (developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login).
 *
 * Known Meta regression: the parameter has been reported as silently ignored
 * for some accounts, in which case the "Log in with Facebook" button can
 * still appear — the exchange below then surfaces Meta's platform error
 * verbatim, which is the signal to fall back to the Facebook-login flavour.
 */
export const INSTAGRAM_ENABLE_FB_LOGIN = "0"

export const FACEBOOK_GRAPH_API_URL = "https://graph.facebook.com"

/** Graph version used when publishing through the Facebook Login flavour. */
export const FACEBOOK_GRAPH_API_VERSION = "v27.0"

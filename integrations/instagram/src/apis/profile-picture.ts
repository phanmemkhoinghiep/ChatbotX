import { DEFAULT_API_VERSION } from "../constants"
import { rescue } from "../exception"
import { instagramBusinessClient } from "../lib/http-client"

type ProfilePictureResponse = { profile_picture_url?: string }

/**
 * The profile picture URL of the Instagram professional account behind an
 * `GET /{instagram-account-id}?fields=profile_picture_url` — BISU token:
 * `/me` là system user của business portfolio, không phải tài khoản Instagram.
 * The URL is a temporary CDN link, so callers must re-host the image. The token
 * goes in the Authorization header. Returns `null` when the field is absent.
 * Docs: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/get-started
 */
export const fetchInstagramProfilePictureUrl = (props: {
  igId: string
  accessToken: string
  version?: string
}): Promise<string | null> => {
  const { igId, accessToken, version = DEFAULT_API_VERSION } = props
  const endpoint = `${version}/${igId}`

  return rescue(endpoint, async () => {
    const queries = new URLSearchParams({ fields: "profile_picture_url" })
    const response = await instagramBusinessClient.get<ProfilePictureResponse>(
      `${endpoint}?${queries.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    return response.profile_picture_url || null
  })
}

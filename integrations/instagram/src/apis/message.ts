import { formatMetaMessageText } from "@chatbotx.io/utils/meta-text-formatting"
import { DEFAULT_API_VERSION } from "../constants"
import { rescue } from "../exception"
import { instagramBusinessClient } from "../lib/http-client"
import type {
  InstagramAuthValue,
  InstagramSendMessageRequest,
  InstagramSendMessageResponse,
} from "../schema"

export const sendMessage = (
  auth: InstagramAuthValue,
  payload: InstagramSendMessageRequest,
): Promise<InstagramSendMessageResponse> => {
  const version = auth.metadata.version ?? DEFAULT_API_VERSION
  // BISU token: `/me` là system user của business portfolio, không phải tài
  // khoản Instagram → phải ghi rõ id tài khoản trong path.
  const endpoint = `${version}/${auth.metadata.igId}/messages`
  const { message } = payload

  return rescue(endpoint, () =>
    instagramBusinessClient.post<InstagramSendMessageResponse>(endpoint, {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.tokens.accessToken}`,
      },
      json: message
        ? { ...payload, message: formatMetaMessageText(message) }
        : payload,
      retry: 0,
    }),
  )
}

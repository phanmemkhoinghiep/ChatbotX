import {
  HandleRequestType,
  Integration,
  type IntegrationDefinition,
  oauth2Auth,
  probeVerify,
} from "@chatbotx.io/sdk"
import {
  isMetaMessageEchoOnlyWebhook,
  META_ECHO_FLAG,
} from "@chatbotx.io/utils/meta-webhook-echo"
import {
  exchangeCodeForToken,
  generateAuthUrl,
  fetchAssignedInstagramAccounts,
  fetchInstagramAccountById,
  verifyUnifiedToken,
} from "./apis/auth"
import {
  subscribePageToInstagramWebhook,
  unsubscribePageFromInstagramWebhook,
} from "./apis/page"
import { getPostDetails } from "./apis/post"
import { DEFAULT_API_VERSION } from "./constants"
import { InstagramAPIException } from "./exception"
import { botHandlers } from "./handlers/bot"
import { commentHandlers } from "./handlers/comment"
import { contactHandlers } from "./handlers/contact"
import { conversationHandlers } from "./handlers/conversation"
import { messageHandlers } from "./handlers/message"
import { postHandlers } from "./handlers/post"
import { webhookHandler } from "./handlers/webhook"
import { isRevokedTokenError } from "./lib/error-mapper"
import type {
  InstagramActions,
  InstagramAuthValue,
  InstagramConfig,
} from "./schema"

const config: IntegrationDefinition<
  InstagramConfig,
  InstagramAuthValue,
  InstagramActions
> = {
  name: "instagram",
  connection: {
    kind: "channel",
    strategy: "oauth_redirect",
    // Một BISU token phủ được nhiều tài khoản Instagram của business
    // portfolio → người dùng chọn tài khoản muốn nối ở màn hình picker.
    multiAccount: true,
    configFields: [],
    authorizeUrl: ({ credential, callbackUrl, state }) => {
      const config = credential as InstagramConfig
      return generateAuthUrl({
        clientId: config.clientId,
        configId: config.configId,
        loginUrl: config.loginUrl,
        redirectUrl: callbackUrl,
        state,
      })
    },
    exchangeCode: async ({ code, callbackUrl, credential }) => {
      const config = credential as InstagramConfig
      const { accessToken, grantedScopes } = await exchangeCodeForToken(
        config,
        code,
        callbackUrl,
      )
      return oauth2Auth(config, callbackUrl, { accessToken }, {
        igId: "",
        igName: "",
        // Unified Login không có Facebook Page: slot này mang chính là
        // Instagram professional account id — giá trị mà mọi path API của
        // Meta dùng (`/{ig-user-id}/messages`, `/{ig-user-id}/subscribed_apps`).
        // Ở bước này chưa biết tài khoản nào được chọn, nên `listCandidates`
        // điền lại giá trị này cho từng tài khoản.
        pageId: "",
        version: config.version,
        username: "",
        grantedScopes,
      }) satisfies InstagramAuthValue
    },
    listCandidates: async ({ auth }) => {
      if (auth.authType !== "oauth2") {
        return []
      }

      const version = auth.version ?? DEFAULT_API_VERSION
      const accounts = await fetchAssignedInstagramAccounts({
        accessToken: auth.tokens.accessToken,
        version,
      })

      // Shape của ConnectionCandidate: `sourceId` + `displayName` để picker
      // hiện tài khoản, `auth` là credential riêng của tài khoản đó (ở đây
      // cùng một BISU token cho mọi tài khoản được chia sẻ).
      return accounts.map((account) => ({
        sourceId: account.id,
        displayName: account.name ?? account.username,
        auth: oauth2Auth(
          auth,
          auth.redirectUrl,
          { accessToken: auth.tokens.accessToken },
          {
            igId: account.id,
            igName: account.name ?? account.username,
            pageId: account.id,
            version,
            username: account.username,
            grantedScopes: auth.metadata.grantedScopes,
          },
        ) satisfies InstagramAuthValue,
      }))
    },
    candidateToConfig: (auth) => ({
      pageId: auth.metadata.pageId,
      username: auth.metadata.username,
    }),
    describe: (auth) => ({
      sourceId: auth.metadata.igId,
      displayName: auth.metadata.igName,
    }),
    verify: async ({ auth }) =>
      await probeVerify(
        async () => {
          const account = await fetchInstagramAccountById({
            igId: auth.metadata.igId,
            accessToken: auth.tokens.accessToken,
            version: auth.version,
          })
          if (!account || account.id !== auth.metadata.igId) {
            throw new Error("Instagram account could not be verified")
          }
        },
        {
          label: "Instagram connection",
          expiresAt: auth.tokens.expiresAt,
          isRevoked: isRevokedTokenError,
        },
      ),
    isRevokedTokenError,
    webhook: {
      subscribe: ({ auth }) =>
        subscribePageToInstagramWebhook({
          igId: auth.metadata.pageId,
          accessToken: auth.tokens.accessToken,
          version: auth.metadata.version,
        }),
      unsubscribe: ({ auth }) =>
        unsubscribePageFromInstagramWebhook({
          igId: auth.metadata.pageId,
          accessToken: auth.tokens.accessToken,
          version: auth.metadata.version,
        }),
    },
  },
  channels: {
    channel: {
      message: messageHandlers,
      comment: commentHandlers,
      conversation: conversationHandlers,
      contact: contactHandlers,
      bot: botHandlers,
      post: postHandlers,
    },
  },
  actions: {
    getPostDetails,
  },
  webhookEcho: {
    markers: [META_ECHO_FLAG],
    isEchoOnly: isMetaMessageEchoOnlyWebhook,
  },
  handleRequest: async (props) => {
    const segments = new URL(props.req.url).pathname.split("/")
    const action = segments.pop()

    switch (action) {
      case HandleRequestType.webhook:
        return await webhookHandler(props)
      default:
        throw new InstagramAPIException(
          `${props.req.method} ${props.req.url} is not implemented`,
        )
    }
  },
  disconnect: async (auth: InstagramAuthValue): Promise<void> => {
    await unsubscribePageFromInstagramWebhook({
      igId: auth.metadata.pageId,
      accessToken: auth.tokens.accessToken,
      version: auth.metadata.version,
    })
  },
  refreshAuth: async ({ auth }) => {
    // BISU token (business portfolio) **không** refresh được bằng
    // `ig_refresh_token`/`fb_exchange_token` — vòng đời của nó do Business
    // Integration System User Access Token Management API quản lý. Vì vậy
    // "refresh" ở đây là kiểm tra token còn dùng được: hết hạn hoặc bị thu
    // hồi thì ném lỗi để platform đánh dấu kênh cần kết nối lại, thay vì
    // âm thầm giữ một token chết.
    const usable = await verifyUnifiedToken({
      accessToken: auth.tokens.accessToken,
      version: auth.version,
    })
    if (!usable) {
      throw new InstagramAPIException(
        "Instagram token is no longer valid — reconnect the channel",
      )
    }
    return auth
  },
}

export const integration = new Integration<
  IntegrationDefinition<InstagramConfig, InstagramAuthValue, InstagramActions>
>(config)

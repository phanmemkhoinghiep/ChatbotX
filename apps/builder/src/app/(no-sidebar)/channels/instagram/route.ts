import type { NextRequest } from 'next/server'
import { checkInstagramLoginApp } from '@chatbotx.io/integration-instagram'
import { startChannelConnect } from '@/features/channel-connect/lib/start-channel-connect'

/**
 * Reached only via a redirect from `/channels/create?channel=instagram-direct`
 * (never linked to directly) — a Server Component's render can't itself
 * start a `ConnectSession` down a path that could redirect to
 * `/channels/create?error=...` (see `createFirstWorkspace`), so this hands
 * off to `startChannelConnect`, shared with the sibling
 * `instagram-facebook`/`create/messenger` routes.
 */
export async function GET(req: NextRequest) {
  return await startChannelConnect(req, {
    provider: 'instagram',
    selectPath: (sessionId) =>
      `/channels/instagram/select?session=${sessionId}`,
    // Meta chỉ phục vụ `graph.instagram.com` cho app đã bật sản phẩm
    // "Instagram API with Instagram Login". App chỉ có Facebook/Messenger sẽ
    // khiến trang đăng nhập của Meta báo *"Invalid platform app"* sau khi
    // người dùng đã điền thông tin — dò trước để báo ngay trong CRM.
    preflight: async ({ credential }) => {
      const check = await checkInstagramLoginApp({
        clientId: String(credential.clientId ?? ''),
        clientSecret: String(credential.clientSecret ?? ''),
        configId: credential.configId ? String(credential.configId) : undefined,
        loginUrl: credential.loginUrl ? String(credential.loginUrl) : undefined,
        version: credential.version ? String(credential.version) : undefined,
      })

      return check.supported ? null : 'instagramAppPlatform'
    },
  })
}

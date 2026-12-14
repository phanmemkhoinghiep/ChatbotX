# Kế hoạch re-factor: tách ứng dụng theo (nền tảng × công việc)

> Kế hoạch — viết trước khi thực hiện. Bản tóm tắt chiến lược ở
> [`meta-app-split-strategy.md`](./meta-app-split-strategy.md).
>
> **Phạm vi: mọi nền tảng, không chỉ Meta.** Một nền tảng có thể phục vụ nhiều công việc
> (Instagram nhắn tin *và* đăng bài; Facebook đăng bài *và* quảng cáo; TikTok nhắn tin, đăng bài,
> quảng cáo) — và mỗi công việc cần một ứng dụng riêng để tập quyền tối thiểu.

## 1. Bối cảnh

Phòng khám dùng **một tài khoản admin duy nhất** để thiết lập; các tài khoản còn lại là
agent, chỉ làm việc theo ca và KPI. Ba công việc tách bạch, mỗi công việc có thể đi qua nhiều
nền tảng:

| Công việc | Ví dụ nền tảng |
|---|---|
| **1. Nhắn tin** (inbox) | Messenger, Instagram (Unified Login), Threads, TikTok, Zalo, WhatsApp, Webchat |
| **2. Đăng bài & bình luận tự động** | Facebook Page, Instagram, Threads, TikTok |
| **3. Quảng cáo & đo chuyển đổi** | Facebook Ads, Instagram Ads, TikTok Ads, Conversions API, Catalog |

**Vì sao tách:** một ứng dụng gộp mọi quyền ⇒ mỗi quyền là một lần App Review. Với một phòng
khám chỉ cần nhắn tin, việc phải xin thêm `ads_management`, `page_events`, `leads_retrieval` là
rủi ro bị Meta từ chối và mất thời gian vô ích — và tệ hơn: một lần từ chối kéo theo cả
ứng dụng.

**Đã chốt:** đăng bài dùng **tài khoản khác** (khác tài khoản của workspace nhắn tin) ⇒
workspace "Năng lượng" có kênh IG/FB riêng.

## 2. Nguyên tắc

> **Một (nền tảng × công việc) = một ứng dụng = một credential.**

- Ứng dụng chỉ xin quyền của **đúng công việc** ⇒ mỗi quyền chỉ đi qua một lần App Review.
- Cùng nền tảng, khác công việc ⇒ **khác ứng dụng** (tiêu chí: nhắn tin và quảng cáo không
  bao giờ dùng chung ứng dụng).
- Cùng nền tảng, cùng công việc, nhiều workspace ⇒ dùng chung ứng dụng (xem §8 nếu cần tách
  theo workspace).

## 3. Hiện trạng trong ChatbotX

Credential hiện gắn theo **(chủ sở hữu, loại credential)** và `loại credential` =
**nền tảng** (chưa tách công việc):

| Nền tảng | Công việc | Credential type | Đúng / sai |
|---|---|---|---|
| Meta (Page) | nhắn tin | `messenger` | ✅ |
| Meta (Page) | **đăng bài & bình luận** | **dùng chung `messenger`** | ❌ app nhắn tin bị kéo `pages_manage_posts`, `pages_read_engagement` |
| Meta (Page) | **quảng cáo / CAPI / Catalog** | **dùng chung `messenger`** | ❌ app nhắn tin bị kéo `ads_read`, `ads_management`, `page_events`, `leads_retrieval` |
| Meta (Page) | **bình luận tự động FB** | **dùng chung `messenger`** | ❌ |
| Instagram | nhắn tin (Unified Login) | `instagram` | ✅ (quyền nằm ở *configuration* của app) |
| Instagram | **đăng bài** | **dùng chung `instagram`** | ❌ |
| Threads | nhắn tin **+ đăng bài** | `threads` | ❌ app nhắn tin bị kéo `threads_content_publish` |
| TikTok | nhắn tin | `tiktok` | ✅ |
| TikTok | đăng bài | `tiktokPublishing` | ✅ **mẫu đã có sẵn trong repo** |
| Zalo | nhắn tin (OA + cá nhân) | `zalo` / `zaloPersonal` | ✅ |
| WhatsApp | nhắn tin | `whatsapp` | ✅ |

**Mẫu để nhân rộng chính là TikTok**: một nền tảng, hai công việc, hai loại credential, hai ứng dụng.

## 4. Mô hình đích

| Nền tảng | Công việc | Credential type (đích) | Ứng dụng | Quyền xin |
|---|---|---|---|---|
| Meta | nhắn tin | `messenger` | A1 | `pages_messaging`, `pages_show_list` |
| Meta | đăng bài & bình luận | `messengerPublishing` | A2 | `pages_manage_posts`, `pages_read_engagement`, `pages_show_list`, `pages_manage_engagement` |
| Meta | quảng cáo & CAPI & Catalog | `messengerAds` | A3 | `ads_read`, `ads_management`, `pages_manage_ads`, `pages_manage_metadata`, `page_events`, `leads_retrieval`, `business_management` |
| Instagram | nhắn tin | `instagram` | A1 | lấy từ *configuration* của app (không gửi scope) |
| Instagram | đăng bài | `instagramPublishing` | A2 | lấy từ *configuration* của app |
| Threads | nhắn tin | `threads` | A1 | `threads_basic`, `threads_read_replies`, `threads_manage_replies` |
| Threads | đăng bài | `threadsPublishing` | A2 | `threads_basic`, `threads_content_publish`, `threads_manage_replies`, `threads_delete` |
| TikTok | nhắn tin | `tiktok` | A1 | (theo cấu hình app TikTok) |
| TikTok | đăng bài | `tiktokPublishing` ✅ | A2 | `user.info.basic`, `video.publish` |
| Zalo | nhắn tin | `zalo` / `zaloPersonal` | A1 | (theo cấu hình app Zalo) |
| WhatsApp | nhắn tin | `whatsapp` | A1 | (theo cấu hình app WhatsApp) |

Quy ước đặt tên: `<nền tảng>` (giữ nguyên — không phá credential cũ) và `<nền tảng><Công việc>`
cho công việc phái sinh. `instagramFacebook` (luồng Facebook-login của Instagram) **đã bị gỡ** —
không còn trong mô hình.

## 5. Cơ chế dùng chung (không phải làm riêng cho từng nền tảng)

| Cơ chế | Trạng thái | Ghi chú |
|---|---|---|
| `purpose` trên credential: `messaging` / `publishing` / `ads` | ✅ xong (Meta) | quyết định **tập quyền được xin** → mở rộng cho mọi nền tảng bằng cùng một trường |
| Bảng preset quyền theo (họ nền tảng, công việc) | ✅ xong (Meta) — `packages/utils/src/meta-app-purpose.ts` | thêm `tiktok`, `threads`, `zalo`, `whatsapp` |
| Tách credential theo công việc | ⬜ bước 1 | thêm loại credential mới + chuyển call site |
| Form credential có ô "Mục đích ứng dụng" | ✅ xong (Meta) | dùng lại cho mọi loại credential mới |

## 6. Các bước thực hiện

### Bước 1 — Tách `messenger` thành 3 loại credential

Thêm vào `packages/database/src/partials/credential.ts` (enum `credentialTypes` + schema lưu trữ +
schema public + schema update, mẫu `messenger`):

- `messengerPublishing` — cùng shape với `messenger`
- `messengerAds` — cùng shape với `messenger`

Chuyển call site (hiện đang mượn `messenger`):

| File | Hiện | Việc |
|---|---|---|
| `apps/builder/src/features/integration-facebook-ads/actions/connect-redirect.ts:22` | `messenger` | → `messengerAds` |
| `apps/builder/src/features/ads-campaign/actions/connect-redirect.ts:36` | `messenger` | → `messengerAds` |
| `apps/builder/src/features/facebook-lead-ad-automation/actions/connect-lead-ads.action.ts:28` | `messenger` | → `messengerAds` (+ `leads_retrieval`) |
| `apps/builder/src/features/products/actions/meta-catalog.action.ts:37` | `messenger` | → `messengerAds` |
| `apps/builder/src/app/integrations/[...integration]/callback.ts` (`case "facebookAds"`) | `messenger` | → `messengerAds` |
| `apps/builder/src/features/fb-comments/components/create-fb-comment-form.tsx:22` | `messenger` | → `messengerPublishing` (bình luận FB = công việc đăng bài) |
| `apps/builder/src/features/facebook-marketing-messages/*` | `messenger` | **giữ nguyên** (tính năng của Messenger) |

Thêm thẻ cấu hình credential cho 2 loại mới trong
`apps/builder/src/features/platform-credentials/manage-platform-credentials.tsx` (mẫu: thẻ Messenger),
kèm ô "Mục đích ứng dụng" và preset quyền tương ứng (`META_APP_PURPOSE_SCOPES`).

### Bước 2 — Tách `threads` (đăng bài) và `instagram` (đăng bài)

- `threadsPublishing` — cho đăng bài Threads.
- `instagramPublishing` — cho đăng bài IG qua app riêng. Lưu ý: Instagram (Unified Login) **không
  gửi `scope`** trong URL authorize — quyền nằm trong *configuration* (`config_id`) trên Meta ⇒
  việc tách ứng dụng IG là **thao tác trên Meta**, code chỉ cần biết credential nào dùng.
- Kiểm tra sau khi tách: `packages/utils/src/publish-destination.ts` (`PUBLISH_REQUIRED_SCOPES`) và
  `packages/utils/src/social-account.ts` (`missingSocialScopes`) phải báo đúng tập quyền của từng
  công việc.

### Bước 3 — Mở rộng cơ chế "mục đích" cho các nền tảng còn lại

`packages/utils/src/meta-app-purpose.ts` → đổi tên thành `app-purpose.ts` (không còn riêng Meta) và
thêm preset cho `tiktok`, `threads`, `zalo`, `whatsapp`. Tái sử dụng cho mọi loại credential có
`purpose`.

### Bước 4 — Vận hành trên Meta (không có code)

Tạo ứng dụng trên Meta for Developers cho từng (nền tảng × công việc):

| Ứng dụng | Sản phẩm bật | Quyền | Redirect URI | Webhook callback |
|---|---|---|---|---|
| A1 — Meta nhắn tin | Messenger | `pages_messaging`, `pages_show_list` | `.../integrations/messenger/callback` | `.../integrations/messenger/webhook` |
| A2 — Meta đăng bài | Instagram (Unified) + Threads | `instagram_content_publish`, `instagram_manage_comments`, `threads_content_publish`… | `.../integrations/instagram/callback`, `.../integrations/threads/callback` | tương ứng |
| A3 — Meta quảng cáo | Facebook Ads + Conversions API + Catalog | `ads_read`, `ads_management`, `pages_manage_ads`, `page_events`, `leads_retrieval`, `business_management` | `.../integrations/facebook-ads/callback` | — |

Mỗi ứng dụng một lần App Review, chỉ với quyền của nó.

### Bước 5 — Cấu hình trong CRM

Cài đặt nền tảng → Platform credentials → chọn loại credential + **"Mục đích ứng dụng"** → điền
client id/secret/version/verify token → lưu. Sau đó **kết nối lại** kênh (token cũ không tự có
quyền mới).

## 7. Kiểm thử

| Bước | Cách kiểm | Mong đợi |
|---|---|---|
| Type gate | `docker compose build builder` | build fail nếu lỗi type (đã bật) |
| Quyền xin đúng | kết nối lại 1 kênh → đọc `debug_token` | granted scopes = preset của mục đích |
| Cô lập ứng dụng | `debug_token` từng app | app nhắn tin không có `ads_*`/`pages_manage_posts`; app đăng bài không có `ads_*`; app ads không có `pages_messaging` |
| Workspace nhắn tin | nhắn từ IG/FB | vào Inbox workspace nhắn tin |
| Workspace năng lượng | đăng bài + bình luận | dùng app A2, không báo thiếu quyền |
| Workspace quảng cáo | chiến dịch / Lead Ads / CAPI | dùng app A3 |

## 8. Giai đoạn sau (nếu cần)

**Credential theo workspace** — thêm `workspaceId` (nullable) vào `PlatformCredential`, thứ tự tra cứu
`(workspace, type) → (owner, type) → platform`. Cần migration (sinh nhưng **không tự apply` —
`AGENTS.md`), sửa `packages/database/src/schema/platform-credential.ts`,
`packages/business/src/platform-credential/service.ts`,
`apps/builder/src/lib/platform-credential-owner.ts`,
`apps/builder/src/features/platform-credentials/scope.ts` (+ form), và worker khi gửi tin.
Cần khi: cùng một (nền tảng × công việc) phải dùng **hai ứng dụng khác nhau** trong hai
workspace.

## 9. Lưu ý

- **Instagram (Unified Login)** không gửi `scope` trong URL authorize — quyền nằm trong
  *configuration* (`config_id`) trên Meta. Muốn bỏ quyền phải sửa ở Meta.
- Meta đang rollout dần "Facebook login" của Unified Login; lỗi *"The Facebook login method is not
  currently supported for this app"* là lỗi phía Meta, thử lại sau.
- Ứng dụng mới chỉ cấp quyền ở mức **Standard Access** cho tài khoản có vai trò trong app; dùng
  thật với khách phải qua App Review.
- Mỗi ứng dụng cần **redirect URI** và **webhook callback URL** riêng, đăng ký đúng host
  (`crm.binhancare.vn`).
- TikTok có hạn chế riêng (đăng bài qua API cần app riêng — repo đã làm sẵn với
  `tiktokPublishing`); khi nhân rộng sang nền tảng khác phải kiểm tra giới hạn API của từng nền
  tảng.

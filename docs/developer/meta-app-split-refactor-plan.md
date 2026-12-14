# Kế hoạch re-factor: tách ứng dụng Meta theo mục đích (3 app × 3 workspace)

> Tài liệu kế hoạch — viết trước khi thực hiện. Bản tóm tắt chiến lược ở
> [`meta-app-split-strategy.md`](./meta-app-split-strategy.md).

## 1. Bối cảnh

Phòng khám dùng **một tài khoản admin duy nhất** để thiết lập; các tài khoản còn lại là
agent, chỉ làm việc theo ca và KPI. Ba công việc tách bạch:

| # | Công việc | Workspace | Ứng dụng Meta |
|---|---|---|---|
| 1 | Nhắn tin (inbox) | **A — Nhắn tin** | **App A1** |
| 2 | Đăng bài & bình luận tự động | **B — Năng lượng** | **App A2** |
| 3 | Quảng cáo & đo chuyển đổi | **C — Quảng cáo** | **App A3** |

**Vì sao tách:** một ứng dụng Meta gộp mọi quyền ⇒ mỗi quyền là một lần App Review. Với một
phòng khám chỉ cần nhắn tin, việc phải xin thêm `ads_management`, `page_events`,
`leads_retrieval` là rủi ro bị Meta từ chối và mất thời gian vô ích.

**Đã chốt:** tính năng đăng bài dùng **tài khoản khác** (khác tài khoản của workspace A) ⇒
workspace B có kênh IG/FB riêng, chuyên đăng bài + bình luận.

## 2. Mô hình đích

| Workspace | Loại credential | App | Quyền được xin |
|---|---|---|---|
| A — Nhắn tin | `messenger` | A1 | `pages_messaging`, `pages_show_list` |
| A — Nhắn tin | `instagram` (Unified Login) | A1 | quyền nằm trong *configuration* của app trên Meta |
| B — Năng lượng | `instagram` / `threads` | A2 | `instagram_content_publish`, `instagram_manage_comments`, `threads_*` |
| C — Quảng cáo | **`facebookAds` (mới)** | A3 | `ads_read`, `ads_management`, `pages_manage_ads`, `pages_manage_metadata`, `page_events`, `leads_retrieval`, `business_management` |

**Không cần credential theo workspace** ở giai đoạn này: mỗi loại credential chỉ dùng ở một
workspace, nên không bao giờ tranh nhau ứng dụng. (Xem §6 nếu về sau cần tách cùng một loại
credential cho nhiều workspace.)

## 3. Những gì đã xong (không làm lại)

| Việc | Commit | Trạng thái |
|---|---|---|
| Cơ chế "mục đích ứng dụng" — credential giữ `purpose` + `scopes`, quyết định tập quyền xin khi connect | `0d4e91eb5` | đã deploy |
| Form credential Messenger/Threads có ô chọn mục đích (4 lựa chọn, 21 locale) | `0d4e91eb5` | đã deploy |
| Gỡ `pages_read_user_content` khỏi danh sách quyền xin (không endpoint nào dùng) | `77b0bcf14`, `2d5ef9de4` | đã deploy |
| Type gate trong Docker build (`check-types` trước khi build) | `55cfa5425` | đã deploy |
| Sửa 10 lỗi type của repo | `43c9078bf` | đã deploy |

## 4. Phần còn phải làm

### Bước 1 — Loại credential `facebookAds` (tách app Ads khỏi app nhắn tin)

Hiện luồng Ads **mượn** credential `messenger`, nên app nhắn tin bị buộc mang quyền ads:

| File | Hiện trạng | Việc cần làm |
|---|---|---|
| `packages/database/src/partials/credential.ts` | — | thêm `facebookAds` vào `credentialTypes` + schema lưu trữ + schema public + schema update (mẫu: `messenger`) |
| `apps/builder/src/features/integration-facebook-ads/actions/connect-redirect.ts:22` | `type: "messenger"` | → `type: "facebookAds"` |
| `apps/builder/src/features/ads-campaign/actions/connect-redirect.ts:36` | `type: "messenger"` | → `type: "facebookAds"` |
| `apps/builder/src/features/facebook-lead-ad-automation/actions/connect-lead-ads.action.ts:28` | `type: "messenger"` | → `type: "facebookAds"` (kèm scope `leads_retrieval`) |
| `apps/builder/src/features/products/actions/meta-catalog.action.ts:37` | `type: "messenger"` | → `type: "facebookAds"` (catalog đi cùng nhóm ads) |
| `apps/builder/src/app/integrations/[...integration]/callback.ts` (`case "facebookAds"`) | `type: "messenger"` | → `type: "facebookAds"` |
| `apps/builder/src/features/platform-credentials/manage-platform-credentials.tsx` | chưa có thẻ Ads | thêm thẻ cấu hình credential `facebookAds` (mẫu: thẻ Messenger) |
| `apps/builder/src/features/meta-conversions/lib/start-meta-capi-oauth.ts` | `"messenger" \| "instagramFacebook"` | CAPI cho kênh IG/Threads dùng app của chính kênh (không đổi); CAPI cho Ads dùng app Ads |

**Rủi ro:** các luồng Ads còn lại (`facebook-marketing-messages`) **giữ nguyên** credential
`messenger` — đó là tính năng của Messenger, không phải Ads.

### Bước 2 — Cơ chế "mục đích" cho credential `facebookAds`

Dùng lại preset đã có (`packages/utils/src/meta-app-purpose.ts` → `META_APP_PURPOSE_SCOPES.ads.facebookAds`),
thêm `purpose`/`scopes` vào schema của `facebookAds`, và cho form chọn mục đích.

### Bước 3 — Đăng bài & bình luận dùng tài khoản riêng

- Workspace B kết nối **kênh IG/FB riêng** (credential `instagram`/`threads` → App A2).
- Kiểm tra: `packages/utils/src/publish-destination.ts` (`PUBLISH_REQUIRED_SCOPES`) và
  `packages/utils/src/social-account.ts` (`missingSocialScopes`) — bảo đảm báo đúng tập quyền
  của app A2, không kéo quyền ads vào.
- Bình luận tự động trên Facebook hiện dùng credential `messenger`
  (`apps/builder/src/features/fb-comments/components/create-fb-comment-form.tsx:22`) → chuyển sang
  credential của kênh IG/FB ở workspace B (tức `instagram`/`threads`).

### Bước 4 — Vận hành trên Meta (không có code)

1. Tạo 3 ứng dụng Business trong Meta for Developers, cùng business portfolio.
2. **App A1 (nhắn tin)**: bật sản phẩm Messenger (và Instagram nếu dùng Unified Login).
   Quyền: `pages_messaging`, `pages_show_list`. Đăng ký redirect URI
   `https://crm.binhancare.vn/integrations/messenger/callback` + webhook callback URL.
3. **App A2 (đăng bài)**: bật Instagram (Unified Login — cấu hình `config_id`, quyền chỉ
   `instagram_content_publish` + `instagram_manage_comments`) và/hoặc Threads.
   Redirect URI `.../integrations/instagram/callback`, `.../integrations/threads/callback`.
4. **App A3 (quảng cáo)**: bật Facebook Ads + Conversions API + Catalog.
   Quyền: `ads_read`, `ads_management`, `pages_manage_ads`, `page_events`, `leads_retrieval`,
   `business_management`. Redirect URI `.../integrations/facebook-ads/callback`.
5. App Review: duyệt **đúng các quyền của từng app** (mỗi app một lần duyệt, tối thiểu).

### Bước 5 — Cấu hình trong CRM

Cài đặt nền tảng → Platform credentials → (Messenger / Threads / **Facebook Ads**) → chọn
**"Mục đích ứng dụng"** tương ứng → điền client id/secret/version/verify token → lưu.

> Token đang lưu không tự có quyền mới: sau khi thêm quyền vào app, phải **kết nối lại** kênh.

## 5. Kiểm thử

| Bước | Cách kiểm | Kết quả mong đợi |
|---|---|---|
| Type gate | `docker compose build builder` | build fail nếu có lỗi type (đã bật trong Dockerfile) |
| Quyền xin đúng | bấm "Kết nối lại" trên 1 kênh → đọc `debug_token` | granted scopes = đúng preset của mục đích |
| Workspace A | nhắn tin từ IG/FB | vào Inbox workspace A |
| Workspace B | đăng bài + bình luận tự động | dùng app A2, không báo thiếu quyền |
| Workspace C | tạo chiến dịch / Lead Ads / CAPI | dùng app A3 |
| Cô lập app | `debug_token` trên từng app | app A1 không có `ads_*`; app A3 không có `pages_messaging` |

## 6. Giai đoạn sau (nếu cần)

**Credential theo workspace** — thêm `workspaceId` (nullable) vào `PlatformCredential`, đổi thứ tự tra
cứu `(workspace, type) → (owner, type) → platform`. Cần một migration (sinh nhưng **không tự apply**
— `AGENTS.md`), và sửa: `packages/database/src/schema/platform-credential.ts`,
`packages/business/src/platform-credential/service.ts`,
`apps/builder/src/lib/platform-credential-owner.ts`,
`apps/builder/src/features/platform-credentials/scope.ts` (+ form), và worker khi gửi tin.
Cần khi: cùng một loại kênh phải dùng **hai ứng dụng khác nhau** trong hai workspace.

## 7. Điểm cần lưu ý

- **Instagram (Unified Login)** không gửi `scope` trong URL authorize — quyền nằm trong
  *configuration* (`config_id`) trên Meta. Muốn bỏ quyền phải sửa ở Meta, không sửa ở CRM.
- Meta đang rollout dần "Facebook login" của Unified Login; lỗi *"The Facebook login method is not
  currently supported for this app"* là lỗi phía Meta, thử lại sau.
- App mới chỉ cấp quyền ở mức **Standard Access** cho tài khoản có vai trò trong app; dùng thật
  với khách phải qua App Review.
- Mỗi ứng dụng Meta cần **redirect URI** và **webhook callback URL** riêng, đăng ký đúng host
  (`crm.binhancare.vn`).

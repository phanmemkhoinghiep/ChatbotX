# Kế hoạch re-factor: tách ứng dụng theo (nền tảng × công việc)

> Kế hoạch — viết trước khi thực hiện. Bản tóm tắt chiến lược ở
> [`meta-app-split-strategy.md`](./meta-app-split-strategy.md).
>
> **Phạm vi: mọi nền tảng, không chỉ Meta.** Một nền tảng có thể phục vụ nhiều công việc
> (Instagram nhắn tin *và* đăng bài; Facebook đăng bài *và* quảng cáo; TikTok nhắn tin, đăng bài,
> quảng cáo) — và mỗi công việc cần một ứng dụng riêng để tập quyền tối thiểu.

## 0. Trạng thái triển khai (cập nhật 2026-12-15)

| Phần | Trạng thái | Commit |
|---|---|---|
| Cơ chế "mục đích ứng dụng" (`purpose` + `scopes`) | ✅ xong, đã deploy | `0d4e91eb5` |
| Gỡ `pages_read_user_content` khỏi quyền xin | ✅ xong | `77b0bcf14`, `2d5ef9de4` |
| Type gate trong Docker build (`check-types` trước build) | ✅ xong | `55cfa5425` |
| **Bước 1 — tách app Ads** (`messengerAds`, 5 call site, thẻ "Facebook Ads") | ✅ xong, đã deploy | `32a494537`, `20426816c` |
| **P2 (3b.1–3b.2)** — 3 loại credential publishing + sửa scopes IG | ✅ xong, đã deploy | `874462187` |
| **P2 (3b.3–3b.6)** — business layer + adapter Meta + UI | ✅ xong, **đã deploy** | `c1d9a2d2f`…`150fcd2c5` |
| **P2 3b.5** — bình luận tự động qua app đăng bài | ✅ xong, **đã deploy** | `9dd181e1c` |
| Migration `20261214090000_allow_social_account_providers` | ✅ **đã apply** | `64e48b3cf` (sửa lỗi type) |

### Lần deploy 2026-12-15

- Migration **đã apply** trên DB production (ledger `drizzle.__drizzle_migrations`, dòng
  `20261214090000_allow_social_account_providers`; `SocialAccount_tiktok_check` và
  `PublishDestination_tiktok_check` đã gỡ, `PublishDestination_provider_binding_check` đã có).
- Image mới: builder `210177f26893`, worker `6b96157648a7`; `up -d builder worker` xong, cả hai
  healthy, `/api/health` trả 200.
- Build đầu tiên **fail** ở type gate (`TS7053` tại `publish-destination/credentials.ts`): nhánh
  `provider === "tiktok"` đã bị gỡ ở commit `c1d9a2d2f` mà chưa thay bằng điều kiện tương đương.
  Sửa ở `64e48b3cf` (TikTok không có binding tài khoản đăng bài → trả `null` ở nhánh inbox).
- Việc còn lại **không phải code**: tạo app A2 trên Meta và kết nối tài khoản đăng bài
  (xem "Bước tiếp theo" bên dưới).

### Phần đã làm trong phiên này

- **Migration** `packages/database/drizzle/20261214090000_allow_social_account_providers/migration.sql`:
  gỡ `SocialAccount_tiktok_check` (bảng `SocialAccount` nhận mọi provider của enum
  `socialProvider`) và thay `PublishDestination_tiktok_check` bằng
  `PublishDestination_provider_binding_check` (chỉ TikTok bắt buộc gắn binding tài khoản đăng bài;
  Meta được gắn hoặc inbox hoặc tài khoản đăng bài). **Chưa apply** — người vận hành duyệt rồi
  `pnpm db:migrate`. Migration viết tay (không kèm `snapshot.json`), giống các migration gần đây;
  chuỗi snapshot của repo vốn đã lệch trước đó (thư mục `20261208`–`20261211` không có snapshot).
- **Business layer**: `tiktokOnly` bị gỡ — `socialAccountPorts` giờ là một adapter cho mỗi mạng;
  nhánh "social account" của `publish-destination/credentials.ts` dùng chung cho mọi provider
  (`fence.kind: "socialAccount"`, `publisherKey` theo provider); `findCredentialSource` và
  `publishDestinationStateRepository` nhận binding của tài khoản đăng bài Meta; trạng thái đích
  đăng bài theo trạng thái tài khoản (`derivePublishState` dùng `socialAccount` thay vì
  `publisherKey === "tiktok"`).
- **Adapter Meta** (`packages/channel-registry/src/social-account.ts` + 3 file trong
  `integrations/{messenger,instagram,threads}/src/apis/publishing-social-account.ts`): đăng nhập
  riêng cho Facebook (Facebook Login → các Page là đích đăng bài, mỗi Page có token riêng),
  Instagram (Unified Login → BISU token, mọi IG account được giao là đích) và Threads (token
  Threads → profile của chính nó). Threads tự làm mới token; Facebook có token dài hạn; IG thì
  không (Meta quản lý vòng đời BISU token).
- **Callback**: nhánh `flow: "socialAccount"` được rút ra khỏi `case "tiktok"` thành một nhánh
  chung trước `switch` — mọi mạng dùng app đăng bài riêng và callback path của riêng nó (Meta
  dùng chung path với inbox: danh sách `redirect_uri` là **theo từng app**).
- **UI**: trang Connect (Posts) liệt kê tài khoản đăng bài của Facebook/Instagram/Threads ngay
  dưới các inbox của mạng đó, kèm nút "Thêm tài khoản đăng bài"; trang Platform credentials có
  thêm 3 thẻ (Facebook/Instagram/Threads publishing app), ô "Mục đích ứng dụng" bị ẩn với app
  đăng bài (mục đích của nó là đăng bài).

### 3b.5 — bình luận tự động đi qua app đăng bài

Bình luận tự động **bản chất là đăng bài tự động** (trả lời dưới bài viết, thả cảm xúc, ẩn bình
luận) → nó thuộc công việc "đăng bài", không thuộc "nhắn tin". Nên:

- `packages/business/src/social-account/publishing-source.ts` (`publishingSourceOfInbox`): inbox nào
  (Messenger / Instagram / Instagram qua Facebook / Threads) ứng với tài khoản đăng bài nào (theo
  `pageId` / `igId` / `threadsUserId`). TikTok không có: app đăng bài của TikTok dùng Content
  Posting API, không trả lời bình luận được.
- `packages/business/src/social-account/publishing-token.ts` (`publishingTokenFor`): token của tài
  khoản đăng bài phủ đúng trang/profile đó (Page token riêng cho Facebook; token của login cho
  IG/Threads). Không phủ đúng thì không dùng — token đó sẽ trả lời nhầm tài khoản.
- `apps/worker/src/lib/publishing-token.ts` (`withPublishingToken`): đổi token trong context của
  lệnh bình luận, kèm auth store **không ghi lại** (token thuộc tài khoản đăng bài, refresh scan
  của nó lo; hạn của token inbox bị bỏ để SDK không refresh nhầm token của app khác bằng
  credential của inbox).
- Áp dụng ở `apps/worker/src/chat/handlers/send-message.ts`: **trả lời công khai** (public reply),
  **thả cảm xúc** và **ẩn bình luận**. Trả lời riêng (private reply) là tin nhắn → vẫn dùng token
  của inbox.
- Fallback: workspace chưa kết nối app đăng bài nào → vẫn dùng token của inbox, y như trước.

Nhờ vậy app nhắn tin (A1) không còn phải xin quyền **ghi** dưới bài viết (trả lời bình luận, thả
cảm xúc, ẩn bình luận): `pages_manage_engagement`, `instagram_manage_comments`,
`threads_manage_replies` chuyển sang app đăng bài (A2) — mỗi quyền là một lần App Review riêng.
Quyền **đọc** bình luận để nhận webhook thì app nhắn tin vẫn phải xin (Meta không có quyền đọc
bình luận riêng cho Instagram) — phần này chưa tách được.

Xem `docs/comment-automation.md` ("Which token a comment action goes out with").

### Bước tiếp theo (người vận hành)

1. **Duyệt + apply migration**: `pnpm --filter @chatbotx.io/database db:migrate` (sau khi đọc
   `20261214090000_allow_social_account_providers/migration.sql`).
   ✅ **Đã apply 2026-12-15** — không cần chạy lại.
2. **Tạo app A2 trên Meta** (Facebook Page / Instagram / Threads — có thể dùng chung một app A2
   cho cả ba, hoặc một app riêng mỗi nền tảng như mô hình đích): quyền theo §3b.1, `redirect_uri`
   là callback path của mạng (Meta cho phép cùng một path ở nhiều app), webhook thì không cần.
   Với Instagram, quyền nằm trong *configuration* của app: nhớ bật
   `instagram_manage_comments` (trả lời bình luận) bên cạnh `instagram_content_publish`.
3. **Nhập app A2** vào Platform credentials (thẻ "Facebook (publishing)" / "Instagram (publishing)"
   / "Threads (publishing)"), rồi vào Posts → Connect bấm "Thêm tài khoản đăng bài".
4. **Kiểm thử** theo §3b.7 — trước hết xem token của tài khoản đăng bài thuộc app A2
   (`debug_token` → `app_id`) và bài đăng đi bằng token đó, không đụng token của inbox.
5. **Kiểm thử bình luận tự động**: khi workspace đã kết nối tài khoản đăng bài, trả lời bình luận
   (và thả cảm xúc / ẩn) phải đi bằng token của A2 — xem log "publishing token" của worker và
   `debug_token` của token đó.

### Quy tắc vận hành khi build Docker (quan trọng — VPS 16GB)

- **Build từng service một**: `docker compose -f docker-compose.dev.yml build builder` rồi mới
  `build worker`; dừng worker trong lúc build builder. Build song song từng tràn RAM và reboot VPS.
- Type gate có sẵn trong Dockerfile → build tự fail khi lỗi type (dùng
  `--build-arg SKIP_TYPECHECK=1` để build nhanh khi cần).
- Sau khi build: `docker compose -f docker-compose.dev.yml up -d builder worker` rồi kiểm
  `/api/health`.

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

### Bước 3b — Publishing: **đăng nhập riêng** (P2, đã chốt)

> **Đã chốt P2:** publishing dùng **đăng nhập riêng** (ứng dụng riêng, token riêng) — y hệt
> cách TikTok đang làm với `tiktokPublishing`. Rõ ràng tách bạch, không cần migration, không
> phụ thuộc việc credential gắn theo workspace (§8).

Hiện trạng: `packages/utils/src/social-account.ts` đặt `connectSupported: false` cho
facebook / instagram / threads ("publishes with the inbox integration token, never a separate
login"), và chỉ TikTok có đăng nhập riêng. Đảo lại cho Meta:

#### 3b.1 — Mở `connectSupported` cho Meta + sửa tập quyền publishing

`packages/utils/src/social-account.ts` → `SOCIAL_PROVIDER_CAPABILITIES`:

| Provider | `connectSupported` | `requiredScopes` (sau khi sửa) |
|---|---|---|
| `facebook` | `false` → **`true`** | `pages_show_list`, `pages_manage_posts`, `pages_read_engagement`, `pages_manage_engagement` |
| `instagram` | `false` → **`true`** | `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments` (tên luồng **Unified Login**; hiện đang ghi `instagram_business_*` — tên của luồng cũ; `instagram_manage_comments` vì trả lời bình luận cũng là đăng bài) |
| `threads` | `false` → **`true`** | `threads_basic`, `threads_content_publish`, `threads_manage_replies`, `threads_delete` |

#### 3b.2 — Loại credential mới cho ứng dụng publishing

Thêm vào `packages/database/src/partials/credential.ts` (mẫu `messengerAds`):
`messengerPublishing`, `instagramPublishing`, `threadsPublishing` — mỗi loại một ứng dụng riêng.

#### 3b.2b — ⚠️ Cần MIGRATION: bảng `SocialAccount` đang giới hạn TikTok

`packages/database/src/schema/social-account.ts`:

```ts
check("SocialAccount_tiktok_check", sql`${table.provider} = 'tiktok'`),
```

Bảng chỉ nhận `provider = 'tiktok'` ở **tầng DB** → muốn lưu tài khoản đăng bài Facebook /
Instagram / Threads thì phải nới ràng buộc CHECK này.

- Migration được **sinh nhưng không tự apply** (`AGENTS.md`: không tự chạy `db:migrate`) — người
  vận hành duyệt rồi áp dụng.
- Kèm theo: `packages/business/src/social-account/operations.ts` có `tiktokOnly(provider)` chặn
  provider khác ("The table is TikTok-only (CHECK); anything else is not a social account") → phải
  bỏ chặn này khi nới CHECK.
- Các phần TikTok-specific khác (creator info, publishing settings cache, `ports`) giữ nguyên cho
  TikTok, Meta dùng đường riêng.

#### 3b.3 — Tổng quát hoá đường đăng nhập social account

`packages/business/src/social-account/service.ts` + `operations.ts` (hiện viết riêng cho TikTok:
scope `user.info.basic` / `video.publish`, đổi token qua Login Kit) → dùng chung được cho Meta vì
khung đã có sẵn: tạo `SocialAccount` row + `auth` riêng + `status`.

Các nơi mở dialog đăng nhập social account (hiện chỉ có cho TikTok) cần thêm Facebook / Instagram /
Threads, và **resolve credential theo loại mới** (`messengerPublishing` …).

#### 3b.4 — Publish destination dùng được token của social account

`packages/business/src/publish-destination/credentials.ts`:

- `loadPublishCredentials` hiện rẽ 2 nhánh: `loadInboxCredentials` (token của inbox) và
  `loadTiktokCredentials` (token của social account, **đang viết riêng cho TikTok**).
- Cần tổng quát hoá nhánh social account: dùng `source.accessToken` + `fence.kind:
  "socialAccount"` cho mọi provider, thay vì một hàm riêng cho TikTok.
- `publishCredentialRepository.findCredentialSource` phải trả về cả binding của social account
  (hiện chỉ TikTok có).
- `packages/channel-registry/src/publish-*-ops.ts` (publisher Facebook / Instagram / Threads): lấy
  `accessToken` từ credentials → không cần đổi, nhưng phải chắc publisher **không** tự lấy token
  của inbox.

#### 3b.5 — Bình luận tự động

`apps/builder/src/features/fb-comments/components/create-fb-comment-form.tsx:22` đang dùng credential
`messenger` → chuyển sang credential publishing (`messengerPublishing`) để bình luận cũng dùng app A2.

#### 3b.6 — UI

- Trang publish destinations (`apps/builder/src/features/publish-destinations`): thêm nút **"Kết nối
  tài khoản đăng bài"** cho Facebook / Instagram / Threads (mẫu: nút của TikTok).
- Sau khi đăng nhập, danh sách "đích đăng bài" của tài khoản đó (Pages / profile) được quản lý
  như tài khoản TikTok.
- Form credential: thêm các loại mới vào trang Platform credentials, với ô "Mục đích ứng dụng"
  đã có.

#### 3b.7 — Kiểm thử

| Bước | Mong đợi |
|---|---|
| Đăng nhập publishing bằng app A2 | token thuộc app A2 (kiểm `debug_token` → `app_id` của token) |
| Đăng bài từ workspace | dùng token của tài khoản publishing, **không** đụng token của inbox |
| Bài đăng lên Page/profile | thành công; quyền `pages_manage_posts` / `instagram_content_publish` có trong token |
| Nhắn tin vẫn chạy | inbox dùng app A1, không bị ảnh hưởng |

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

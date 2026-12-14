# Tách ứng dụng Meta theo mục đích (3 app × 3 workspace)

## Vấn đề

Một ứng dụng Meta duy nhất phải xin **mọi** quyền của mọi tính năng, và mỗi quyền là một lần
App Review riêng. Với một phòng khám chỉ cần nhắn tin, việc phải xin thêm `ads_management`,
`page_events`, `leads_retrieval` là rủi ro bị Meta từ chối và mất thời gian vô ích.

## Chiến lược

Tách thành **3 ứng dụng**, mỗi ứng dụng một mục đích, và **3 workspace** (mỗi workspace một
chủ sở hữu riêng) — vì ChatbotX chọn ứng dụng theo **chủ sở hữu của workspace × loại kênh**
(`PlatformCredential.userId` + `type`), nên hai workspace của cùng một chủ sở hữu vẫn dùng chung
một ứng dụng.

| Workspace | Ứng dụng | Quyền xin (tối thiểu) |
|---|---|---|
| **A — Nhắn tin** | App A1 | `pages_messaging`, `pages_show_list` |
| **B — Đăng bài & bình luận** | App A2 | `pages_manage_posts`, `pages_read_engagement`, `pages_show_list`, `pages_manage_engagement` |
| **C — Quảng cáo & đo chuyển đổi** | App A3 | `ads_read`, `ads_management`, `pages_manage_ads`, `pages_manage_metadata`, `pages_show_list`, `pages_read_engagement`, `business_management`, `page_events`, `leads_retrieval` |

Instagram (Unified Login) không nằm trong bảng này: quyền của nó nằm trong *configuration*
(`config_id`) trên Meta for Developers, không gửi kèm URL authorize — nên chỉ cần bỏ quyền thừa
trong configuration, không cần tách ứng dụng.

## Cách chọn trong CRM

Trong **Cài đặt nền tảng → Platform credentials → Messenger / Threads** có ô **"Mục đích ứng dụng"**:

| Lựa chọn | Tập quyền được xin |
|---|---|
| *Mặc định* | Danh sách mặc định của loại kênh (giữ nguyên hành vi cũ) |
| *Chỉ nhắn tin* | `messaging` |
| *Đăng bài & bình luận* | `publishing` |
| *Quảng cáo & đo chuyển đổi* | `ads` |

Lựa chọn được lưu vào credential (`purpose` + `scopes`) và dùng cho **mọi** lần connect của
ứng dụng đó — không phải mỗi workspace một danh sách.

## Mô hình sở hữu: một tài khoản admin duy nhất

Phòng khám dùng **một** tài khoản admin để thiết lập; các tài khoản còn lại là agent, chỉ
làm việc theo ca và KPI. Nghĩa là **cả 3 ứng dụng thuộc cùng một chủ sở hữu**.

Đây đúng là chỗ ChatbotX cần mở rộng: credential hiện gắn theo
**(chủ sở hữu, loại kênh)** (`PlatformCredential.userId` + `type`), và việc chọn ứng dụng khi
connect được resolve từ **chủ sở hữu của workspace**
(`resolveCredentialOwnerIdForWorkspace` → `tenant.ownerId` → `workspace.ownerId`).
⇒ Với một chủ sở hữu, mọi workspace dùng chung **một** ứng dụng cho mỗi loại kênh: chưa
tách được 3 ứng dụng theo 3 workspace.

### Hướng sửa: credential theo workspace

Thêm `workspaceId` (nullable) vào `PlatformCredential` và đổi thứ tự tra cứu:

```
(workspace, type)  →  (owner, type)  →  credential toàn cục (platform)
```

- Một tài khoản admin vẫn thiết lập được cả 3 ứng dụng: chọn "áp dụng cho workspace X" khi
  lưu credential.
- Không cần đổi mô hình người dùng; chỉ đổi cách **chọn ứng dụng**.
- Cần một migration (thêm cột nullable + index) — migration được sinh nhưng **không tự apply**
  (`AGENTS.md`: không tự chạy `db:migrate`).

Các chỗ phải sửa cùng lúc:

| Nơi | Việc |
|---|---|
| `packages/database/src/schema/platform-credential.ts` | thêm `workspaceId` |
| `packages/business/src/platform-credential/service.ts` | `resolveForOwner` → thêm biến thể tra theo workspace; giữ nguyên đường cũ |
| `apps/builder/src/lib/platform-credential-owner.ts` | truyền `workspaceId` xuống khi tra cứu credential (đang chỉ truyền owner) |
| `apps/builder/src/features/platform-credentials/scope.ts` + form | thêm scope "áp dụng cho workspace" (hiện `scope: "user"` ở community vẫn quy về credential toàn cục) |
| `apps/worker/...` (resolve credential khi gửi tin) | tra theo workspace của inbox trước, rồi mới theo owner |

### Hai ràng buộc còn lại (không do cách chọn ứng dụng)

1. **Luồng Ads dùng credential `messenger`**
   (`apps/builder/src/app/integrations/[...integration]/callback.ts`, `case "facebookAds"`) — nên ứng
   dụng Ads phải là ứng dụng `messenger` của workspace C. Sau khi có credential theo workspace thì
   điều này đúng như mong muốn.
2. **Đăng bài dùng token của chính kênh** (`packages/utils/src/publish-destination.ts`) — ứng dụng
   đăng bài và ứng dụng nhắn tin vẫn là một app nếu cùng một tài khoản. Muốn tách hẳn thì cần một
   đăng nhập riêng cho publishing (như TikTok đang có), chưa hỗ trợ cho Facebook/Instagram/Threads.

## Cách kiểm tra ứng dụng đã đủ quyền chưa

Sau khi kết nối, CRM đọc quyền thực sự được cấp (`debug_token`) và so với:

- đăng bài: `packages/utils/src/publish-destination.ts` → `PUBLISH_REQUIRED_SCOPES`
- social accounts: `packages/utils/src/social-account.ts` → `missingSocialScopes`

Thiếu quyền thì giao diện báo rõ danh sách thiếu — thêm quyền vào ứng dụng rồi **kết nối lại**
(token đang lưu không tự có quyền mới).

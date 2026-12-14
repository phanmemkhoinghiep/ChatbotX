/**
 * Mục đích của một ứng dụng Meta (TikTok không dùng khung này).
 *
 * Lý do tồn tại: một ứng dụng Meta duy nhất phải xin **mọi** quyền của
 * mọi tính năng, và mỗi quyền là một lần App Review — với một phòng khám
 * chỉ cần nhắn tin, việc phải xin `ads_management` là rủi ro bị Meta từ chối
 * và mất thời gian. Nên tách ứng dụng theo mục đích:
 *
 *   - `messaging`  — chỉ nhắn tin (inbox)
 *   - `publishing` — đăng bài + trả lời bình luận (dùng token của chính kênh)
 *   - `ads`        — quảng cáo / Lead Ads / CAPI
 *
 * Mỗi ứng dụng có credential riêng (`PlatformCredential` theo owner + loại
 * kênh) và xin **đúng** tập quyền của mục đích đó.
 *
 * Instagram (Unified Login) không nằm trong bảng này: quyền của nó nằm
 * trong *configuration* trên Meta for Developers, không gửi kèm URL authorize.
 */
export const META_APP_PURPOSES = ["messaging", "publishing", "ads"] as const;

export type MetaAppPurpose = (typeof META_APP_PURPOSES)[number];

/**
 * Tập quyền xin cho từng mục đích, theo từng họ nhà cung cấp.
 *
 * `messenger` dùng cho Page/Instagram-login của Facebook, `threads` cho
 * Threads. Mỗi tập là tối thiểu để tính năng đó chạy — không có quyền thừa.
 */
export const META_APP_PURPOSE_SCOPES: Record<
  MetaAppPurpose,
  {
    messenger: readonly string[];
    threads: readonly string[];
    facebookAds: readonly string[];
  }
> = {
  messaging: {
    // Inbox: nhắn/nhận tin trên Page + liệt kê Page của người dùng.
    messenger: ["pages_messaging", "pages_show_list"],
    threads: ["threads_basic", "threads_read_replies", "threads_manage_replies"],
    facebookAds: [],
  },
  publishing: {
    // Đăng bài & trả lời bình luận bằng token của chính kênh.
    messenger: [
      "pages_manage_posts",
      "pages_read_engagement",
      "pages_show_list",
      "pages_manage_engagement",
    ],
    threads: [
      "threads_basic",
      "threads_content_publish",
      "threads_manage_replies",
      "threads_delete",
    ],
    facebookAds: [],
  },
  ads: {
    // Quảng cáo, Lead Ads, Conversions API — cộng phần đọc asset để dựng
    // chiến dịch (ad account, Page, IG account gắn Page).
    messenger: [
      "ads_read",
      "ads_management",
      "pages_manage_ads",
      "pages_manage_metadata",
      "pages_show_list",
      "pages_read_engagement",
      "business_management",
    ],
    threads: [],
    facebookAds: [
      "ads_read",
      "ads_management",
      "pages_manage_ads",
      "pages_read_engagement",
      "pages_show_list",
    ],
  },
};

/**
 * Quyền phải có của một mục đích — để kiểm tra nhanh một ứng dụng đã cấu
 * hình đủ chưa (dùng cho cảnh báo trong form credential).
 */
export const scopesForPurpose = (
  purpose: MetaAppPurpose,
  family: keyof (typeof META_APP_PURPOSE_SCOPES)["messaging"] extends never
    ? never
    : "messenger" | "threads" | "facebookAds",
): readonly string[] => META_APP_PURPOSE_SCOPES[purpose][family];

// @vitest-environment node

import type { ConversationModel } from "@chatbotx.io/database/types"
import { beforeEach, describe, expect, test, vi } from "vitest"

const { mockGetSettings, mockUpdateState } = vi.hoisted(() => ({
  mockGetSettings: vi.fn(),
  mockUpdateState: vi.fn(),
}))

vi.mock("@chatbotx.io/business", () => ({
  inboxTranslationSettingsService: {
    get: mockGetSettings,
  },
}))

vi.mock("@/features/translation/lib/conversation-state", () => ({
  updateConversationTranslationState: mockUpdateState,
}))

import {
  extractLanguageFromParentUrl,
  syncWebchatParentUrlLanguage,
} from "@/features/translation/lib/webchat-language"

const makeConversation = (
  translation?: Record<string, unknown>,
): ConversationModel =>
  ({
    id: "conv-1",
    workspaceId: "ws-1",
    contactId: "contact-1",
    additionalAttributes: translation ? { translation } : null,
  }) as unknown as ConversationModel

describe("extractLanguageFromParentUrl", () => {
  test("normalizes supported ?lang= query parameters", () => {
    expect(extractLanguageFromParentUrl("https://binhancare.vn/?lang=ko")).toBe(
      "ko",
    )
    expect(
      extractLanguageFromParentUrl("https://binhancare.vn/dich-vu?lang=zh-CN"),
    ).toBe("zh-Hans")
    expect(extractLanguageFromParentUrl("https://binhancare.vn/")).toBeNull()
    expect(extractLanguageFromParentUrl("not a url")).toBeNull()
  })
})

describe("syncWebchatParentUrlLanguage", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetSettings.mockResolvedValue({ enabled: true })
    mockUpdateState.mockResolvedValue({ enabledOverride: true, language: "ko" })
  })

  test("sets language and enabledOverride=true for foreign language when workspace translation is active", async () => {
    const conversation = makeConversation()
    await syncWebchatParentUrlLanguage({
      workspaceId: "ws-1",
      workspaceLanguage: "vi",
      conversation,
      parentUrl: "https://binhancare.vn/?lang=ko",
    })

    expect(mockGetSettings).toHaveBeenCalledWith("ws-1")
    expect(mockUpdateState).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      conversation,
      request: { language: "ko", enabledOverride: true },
    })
  })

  test("respects explicit agent opt-out (enabledOverride=false) while still syncing language", async () => {
    const conversation = makeConversation({
      language: "en",
      enabledOverride: false,
    })
    await syncWebchatParentUrlLanguage({
      workspaceId: "ws-1",
      workspaceLanguage: "vi",
      conversation,
      parentUrl: "https://binhancare.vn/?lang=zh-Hans",
    })

    expect(mockUpdateState).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      conversation,
      request: { language: "zh-Hans" },
    })
  })

  test("clears enabledOverride when visitor switches back to workspace language", async () => {
    const conversation = makeConversation({
      language: "ko",
      enabledOverride: true,
    })
    await syncWebchatParentUrlLanguage({
      workspaceId: "ws-1",
      workspaceLanguage: "vi",
      conversation,
      parentUrl: "https://binhancare.vn/?lang=vi",
    })

    expect(mockUpdateState).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      conversation,
      request: { language: "vi", enabledOverride: null },
    })
  })

  test("skips DB writes when conversation already has identical state or no ?lang=", async () => {
    await syncWebchatParentUrlLanguage({
      workspaceId: "ws-1",
      workspaceLanguage: "vi",
      conversation: makeConversation({
        language: "ko",
        enabledOverride: true,
      }),
      parentUrl: "https://binhancare.vn/?lang=ko",
    })
    await syncWebchatParentUrlLanguage({
      workspaceId: "ws-1",
      workspaceLanguage: "vi",
      conversation: makeConversation(),
      parentUrl: "https://binhancare.vn/lien-he",
    })

    expect(mockGetSettings).not.toHaveBeenCalled()
    expect(mockUpdateState).not.toHaveBeenCalled()
  })
})

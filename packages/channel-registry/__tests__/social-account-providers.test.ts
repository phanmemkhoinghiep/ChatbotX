import { describe, expect, test } from "vitest"
import { socialAccountProviders } from "../src/social-account"

const CALLBACK_PATH = /^\/integrations\/[a-z-]+\/callback$/

describe("socialAccountProviders", () => {
  test("every network connects a social account through its own publishing app", () => {
    expect(Object.keys(socialAccountProviders)).toEqual([
      "facebook",
      "instagram",
      "threads",
      "tiktok",
    ])
  })

  test("the adapter names its own network, platform app and callback path", () => {
    const adapter = socialAccountProviders.tiktok
    expect(adapter.provider).toBe("tiktok")
    expect(adapter.callbackPath).toMatch(CALLBACK_PATH)
    expect(adapter.credentialType).toBe("tiktokPublishing")
  })

  test("the Meta networks have a publishing app of their own", () => {
    expect(socialAccountProviders.facebook.credentialType).toBe(
      "messengerPublishing",
    )
    expect(socialAccountProviders.instagram.credentialType).toBe(
      "instagramPublishing",
    )
    expect(socialAccountProviders.threads.credentialType).toBe(
      "threadsPublishing",
    )
    for (const provider of ["facebook", "instagram", "threads"] as const) {
      const adapter = socialAccountProviders[provider]
      expect(adapter.provider).toBe(provider)
      expect(adapter.callbackPath).toMatch(CALLBACK_PATH)
    }
  })

  test("TikTok refreshes its token with the app's credentials", () => {
    expect(socialAccountProviders.tiktok.refreshToken).toBeDefined()
    expect(socialAccountProviders.tiktok.refreshUsesAppCredentials).toBe(true)
  })

  test("a timeout does not need a new login", () => {
    expect(
      socialAccountProviders.tiktok.requiresReconnect(
        new Error("socket hang up"),
      ),
    ).toBe(false)
    expect(
      socialAccountProviders.facebook.requiresReconnect(
        new Error("socket hang up"),
      ),
    ).toBe(false)
  })
})

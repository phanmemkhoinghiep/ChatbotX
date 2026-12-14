import { describe, expect, test } from "vitest"
import { publishingSourceOfInbox } from "../src/social-account/publishing-source"

describe("publishingSourceOfInbox", () => {
  test("a Facebook Page inbox points at the Facebook publishing login", () => {
    expect(
      publishingSourceOfInbox({
        integrationRow: { pageId: "page-1" },
        integrationType: "messenger",
      }),
    ).toEqual({ externalId: "page-1", provider: "facebook" })
  })

  test("both Instagram flavours point at the Instagram publishing login", () => {
    for (const integrationType of ["instagram", "instagramFacebook"]) {
      expect(
        publishingSourceOfInbox({
          integrationRow: { igId: "ig-1", pageId: "page-1" },
          integrationType,
        }),
      ).toEqual({ externalId: "ig-1", provider: "instagram" })
    }
  })

  test("a Threads inbox points at the Threads publishing login", () => {
    expect(
      publishingSourceOfInbox({
        integrationRow: { threadsUserId: "th-1" },
        integrationType: "threads",
      }),
    ).toEqual({ externalId: "th-1", provider: "threads" })
  })

  test("TikTok has none: its publishing app cannot reply to comments", () => {
    expect(
      publishingSourceOfInbox({
        integrationRow: { openId: "tt-1" },
        integrationType: "tiktok",
      }),
    ).toBeNull()
  })

  test("a row without the id answers with none", () => {
    expect(
      publishingSourceOfInbox({
        integrationRow: {},
        integrationType: "messenger",
      }),
    ).toBeNull()
    expect(
      publishingSourceOfInbox({
        integrationRow: { pageId: "  " },
        integrationType: "messenger",
      }),
    ).toBeNull()
  })
})

import { HttpResponse, http, server } from "@chatbotx.io/vitest-config/msw"
import { describe, expect, test } from "vitest"
import {
  exchangeCodeForToken,
  fetchAssignedInstagramAccounts,
  fetchInstagramAccountById,
} from "../src/apis/auth"
import { API_URL, DEFAULT_API_VERSION } from "../src/constants"
import { isRevokedTokenError } from "../src/lib/error-mapper"

const ACCESS_TOKEN = "instagram-bisu-access-token"
const IG_ID = "ig-account-id"

/**
 * Luồng Unified Login: tài khoản Instagram nằm trong
 * `/me/assigned_instagram_accounts` và được gọi bằng id của chính nó.
 */
function mockAssignedAccounts() {
  server.use(
    http.get(`${API_URL}/${DEFAULT_API_VERSION}/me/assigned_instagram_accounts`, ({ request }) => {
      expect(new URL(request.url).searchParams.get("access_token")).toBe(
        ACCESS_TOKEN,
      )
      return HttpResponse.json({
        data: [
          {
            id: IG_ID,
            username: "binhan_care.vn",
            name: "Binh An Care",
          },
        ],
      })
    }),
  )
}

describe("fetchAssignedInstagramAccounts", () => {
  test("returns the accounts shared with the app", async () => {
    mockAssignedAccounts()

    await expect(
      fetchAssignedInstagramAccounts({ accessToken: ACCESS_TOKEN }),
    ).resolves.toEqual([
      {
        id: IG_ID,
        username: "binhan_care.vn",
        name: "Binh An Care",
      },
    ])
  })
})

describe("fetchInstagramAccountById", () => {
  test("reads the account node by its Instagram id", async () => {
    server.use(
      http.get(`${API_URL}/${DEFAULT_API_VERSION}/${IG_ID}`, () =>
        HttpResponse.json({
          id: IG_ID,
          username: "binhan_care.vn",
          name: "Binh An Care",
          profile_picture_url: "https://example.test/avatar.jpg",
        }),
      ),
    )

    await expect(
      fetchInstagramAccountById({
        igId: IG_ID,
        accessToken: ACCESS_TOKEN,
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        id: IG_ID,
        username: "binhan_care.vn",
        name: "Binh An Care",
      }),
    )
  })

  test("preserves revoked-token API errors for connection verification", async () => {
    server.use(
      http.get(`${API_URL}/${DEFAULT_API_VERSION}/${IG_ID}`, () =>
        HttpResponse.json(
          {
            error: {
              code: 190,
              error_subcode: 463,
              message: "Error validating access token: Session has expired.",
              type: "OAuthException",
            },
          },
          { status: 400 },
        ),
      ),
    )

    await expect(
      fetchInstagramAccountById({ igId: IG_ID, accessToken: ACCESS_TOKEN }),
    ).rejects.toSatisfy(isRevokedTokenError)
  })
})

describe("exchangeCodeForToken", () => {
  const settings = { clientId: "id", clientSecret: "secret" }

  test("exchanges the code for a Business Integration System User token", async () => {
    server.use(
      http.get(
        `${API_URL}/${DEFAULT_API_VERSION}/oauth/access_token`,
        ({ request }) => {
          const params = new URL(request.url).searchParams
          expect(params.get("code")).toBe("code")
          expect(params.get("client_id")).toBe("id")
          return HttpResponse.json({ access_token: "bisu-token" })
        },
      ),
    )

    const result = await exchangeCodeForToken(settings, "code")

    expect(result.accessToken).toBe("bisu-token")
  })

  test("fails when Meta returns no access token", async () => {
    server.use(
      http.get(`${API_URL}/${DEFAULT_API_VERSION}/oauth/access_token`, () =>
        HttpResponse.json({}),
      ),
    )

    await expect(exchangeCodeForToken(settings, "code")).rejects.toThrow()
  })
})

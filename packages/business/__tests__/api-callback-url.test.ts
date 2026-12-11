import { describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  assertPublicUrl: vi.fn(),
}))

vi.mock("../src/net/ssrf-guard", () => ({
  assertPublicUrl: mocks.assertPublicUrl,
}))

const { assertApiCallbackUrl, isAllowedInternalApiCallbackUrl } = await import(
  "../src/integration-api/callback-url"
)

describe("API channel internal callback URL allowlist", () => {
  test("matches explicitly allowlisted internal Docker n8n origins", () => {
    const allowlist = "http://binhancare-staging-n8n-1:5678, http://n8n:5678"

    expect(
      isAllowedInternalApiCallbackUrl(
        "http://binhancare-staging-n8n-1:5678/n8n/webhook/crm-reply",
        allowlist,
      ),
    ).toBe(true)
    expect(
      isAllowedInternalApiCallbackUrl(
        "http://n8n:5678/n8n/webhook/test",
        allowlist,
      ),
    ).toBe(true)
  })

  test("does not match unallowed ports, schemes, or internal hosts", () => {
    const allowlist = "http://binhancare-staging-n8n-1:5678"

    expect(
      isAllowedInternalApiCallbackUrl(
        "http://binhancare-staging-n8n-1:9000/secret",
        allowlist,
      ),
    ).toBe(false)
    expect(
      isAllowedInternalApiCallbackUrl("http://169.254.169.254/latest", allowlist),
    ).toBe(false)
    expect(
      isAllowedInternalApiCallbackUrl(
        "javascript:alert(1)",
        allowlist,
      ),
    ).toBe(false)
  })

  test("skips assertPublicUrl when matched and delegates otherwise", async () => {
    mocks.assertPublicUrl.mockReset()
    mocks.assertPublicUrl.mockRejectedValueOnce(new Error("[ssrf-guard] blocked"))

    await expect(
      assertApiCallbackUrl(
        "http://binhancare-staging-n8n-1:5678/n8n/webhook/crm",
        "API channel callback URL",
        "http://binhancare-staging-n8n-1:5678",
      ),
    ).resolves.toBeUndefined()
    expect(mocks.assertPublicUrl).not.toHaveBeenCalled()

    await expect(
      assertApiCallbackUrl(
        "http://127.0.0.1:9000/private",
        "API channel callback URL",
        "http://binhancare-staging-n8n-1:5678",
      ),
    ).rejects.toThrow("[ssrf-guard] blocked")
    expect(mocks.assertPublicUrl).toHaveBeenCalledWith(
      "http://127.0.0.1:9000/private",
      "API channel callback URL",
    )
  })
})

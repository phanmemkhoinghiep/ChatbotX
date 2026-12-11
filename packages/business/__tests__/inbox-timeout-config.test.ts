import { inboxTimeoutConfigInputSchema } from "@chatbotx.io/database/partials"
import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  existsInWorkspace: vi.fn(),
  updateTimeoutConfig: vi.fn(),
}))

vi.mock("@chatbotx.io/database/repositories", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@chatbotx.io/database/repositories")>()),
  flowRepository: {
    existsInWorkspace: mocks.existsInWorkspace,
  },
  inboxRepository: {
    updateTimeoutConfig: mocks.updateTimeoutConfig,
  },
}))

const { inboxService } = await import("../src/inbox/service")

describe("inboxTimeoutConfigInputSchema", () => {
  test("rejects totalTimeoutSeconds smaller than human + ai", () => {
    const result = inboxTimeoutConfigInputSchema.safeParse({
      timeoutConfigEnabled: true,
      preferHumanFirst: true,
      humanReplyTimeoutSeconds: 60,
      aiTimeoutSeconds: 45,
      totalTimeoutSeconds: 100,
      timeoutDefaultReplyFlowId: null,
    })

    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["totalTimeoutSeconds"])
    }
  })

  test("accepts totalTimeoutSeconds equal to or greater than human + ai", () => {
    expect(
      inboxTimeoutConfigInputSchema.safeParse({
        timeoutConfigEnabled: true,
        preferHumanFirst: true,
        humanReplyTimeoutSeconds: 60,
        aiTimeoutSeconds: 45,
        totalTimeoutSeconds: 105,
        timeoutDefaultReplyFlowId: "flow-1",
      }).success,
    ).toBe(true)

    expect(
      inboxTimeoutConfigInputSchema.safeParse({
        timeoutConfigEnabled: true,
        preferHumanFirst: false,
        humanReplyTimeoutSeconds: 60,
        aiTimeoutSeconds: 45,
        totalTimeoutSeconds: 150,
        timeoutDefaultReplyFlowId: null,
      }).success,
    ).toBe(true)
  })

  test("allows disabling timeout config with null thresholds", () => {
    expect(
      inboxTimeoutConfigInputSchema.safeParse({
        timeoutConfigEnabled: false,
        preferHumanFirst: true,
        humanReplyTimeoutSeconds: null,
        aiTimeoutSeconds: null,
        totalTimeoutSeconds: null,
        timeoutDefaultReplyFlowId: null,
      }).success,
    ).toBe(true)
  })
})

describe("inboxService.updateTimeoutConfig", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  test("rejects updates where total < human + ai without hitting DB", async () => {
    await expect(
      inboxService.updateTimeoutConfig({
        workspaceId: "ws-1",
        id: "inbox-1",
        data: {
          timeoutConfigEnabled: true,
          preferHumanFirst: true,
          humanReplyTimeoutSeconds: 60,
          aiTimeoutSeconds: 45,
          totalTimeoutSeconds: 90,
          timeoutDefaultReplyFlowId: null,
        },
      }),
    ).rejects.toMatchObject({ code: "validation", httpStatusCode: 422 })

    expect(mocks.updateTimeoutConfig).not.toHaveBeenCalled()
  })

  test("validates flow ownership and persists valid channel timeout config", async () => {
    mocks.existsInWorkspace.mockResolvedValueOnce(true)
    const updatedInbox = {
      id: "inbox-1",
      workspaceId: "ws-1",
      timeoutConfigEnabled: true,
      preferHumanFirst: true,
      humanReplyTimeoutSeconds: 60,
      aiTimeoutSeconds: 45,
      totalTimeoutSeconds: 105,
      timeoutDefaultReplyFlowId: "flow-1",
    }
    mocks.updateTimeoutConfig.mockResolvedValueOnce(updatedInbox)

    const result = await inboxService.updateTimeoutConfig({
      workspaceId: "ws-1",
      id: "inbox-1",
      data: {
        timeoutConfigEnabled: true,
        preferHumanFirst: true,
        humanReplyTimeoutSeconds: 60,
        aiTimeoutSeconds: 45,
        totalTimeoutSeconds: 105,
        timeoutDefaultReplyFlowId: "flow-1",
      },
    })

    expect(result).toBe(updatedInbox)
    expect(mocks.existsInWorkspace).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      id: "flow-1",
    })
    expect(mocks.updateTimeoutConfig).toHaveBeenCalledTimes(1)
  })
})

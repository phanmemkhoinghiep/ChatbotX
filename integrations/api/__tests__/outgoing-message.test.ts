import { beforeEach, describe, expect, test, vi } from "vitest"

const { mockPostSignedEnvelope } = vi.hoisted(() => ({
  mockPostSignedEnvelope: vi.fn(),
}))

vi.mock("../src/lib/delivery", () => ({
  postSignedEnvelope: mockPostSignedEnvelope,
}))

const { sendFlowStep, sendMessage } = await import(
  "../src/handlers/message/outgoing-message"
)

const ctx = {
  auth: {
    callbackUrl: "https://example.com/callback",
    signingSecret: "secret",
  },
} as never

const contact = { id: "contact-1", sourceId: "source-1" } as never

describe("api sendFlowStep — sendMultipleImages", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPostSignedEnvelope.mockResolvedValue({ messageId: "m_1" })
  })

  test("maps every image into contentAttributes.attachments instead of degrading to text", async () => {
    const result = await sendFlowStep({
      ctx,
      data: {
        contact,
        quickReplies: [],
        step: {
          id: "step-1",
          nodeId: "node-1",
          stepType: "sendMultipleImages",
          images: [
            { id: "img-1", mode: "url", url: "https://example.com/a.png" },
            { id: "img-2", mode: "url", url: "https://example.com/b.png" },
            { id: "img-3", mode: "url", url: "https://example.com/c.png" },
          ],
        },
      },
    } as never)

    expect(mockPostSignedEnvelope).toHaveBeenCalledTimes(1)
    const [{ envelope }] = mockPostSignedEnvelope.mock.calls[0]
    expect(envelope.message.text).toBeNull()
    expect(envelope.message.contentAttributes).toEqual({
      attachments: [
        { url: "https://example.com/a.png", fileType: "image" },
        { url: "https://example.com/b.png", fileType: "image" },
        { url: "https://example.com/c.png", fileType: "image" },
      ],
    })
    expect(result).toEqual({ messageIds: ["m_1"], sentCount: 1 })
  })

  test("rejects an unsupported card instead of degrading it to an empty message", async () => {
    await expect(
      sendFlowStep({
        ctx,
        data: {
          contact,
          quickReplies: [],
          step: {
            id: "step-card-1",
            nodeId: "node-1",
            stepType: "sendCard",
            buttons: [],
            title: "Unsupported card",
          },
        },
      } as never),
    ).rejects.toThrow("Unsupported API flow step: sendCard")

    expect(mockPostSignedEnvelope).not.toHaveBeenCalled()
  })
})

describe("api sendMessage — sender & n8n tracking telemetry", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  test("forwards sender attribution in outbound envelope and returns n8n deliveryMetadata", async () => {
    mockPostSignedEnvelope.mockResolvedValue({
      messageId: "n8n-msg-1",
      workflowId: "wf-123",
      workflowName: "3rd-party-outbound",
      executionId: "exec-999",
      latencyMs: 42,
    })

    const result = await sendMessage({
      ctx,
      data: {
        contact,
        quickReplies: [],
        sender: {
          type: "user",
          userId: "user-118",
          name: "CSKH An",
          email: "cskh@binhancare.vn",
        },
        message: {
          id: "msg-1",
          conversationId: "conv-1",
          text: "Chào anh/chị",
          messageType: "outgoing",
          contentType: "text",
          attachments: [],
          contentAttributes: null,
        },
      },
    } as never)

    expect(mockPostSignedEnvelope).toHaveBeenCalledTimes(1)
    const [{ envelope }] = mockPostSignedEnvelope.mock.calls[0]
    expect(envelope.sender).toEqual({
      type: "user",
      userId: "user-118",
      name: "CSKH An",
      email: "cskh@binhancare.vn",
    })
    expect(result).toEqual({
      messageIds: ["n8n-msg-1"],
      sentCount: 1,
      deliveryMetadata: {
        workflowId: "wf-123",
        workflowName: "3rd-party-outbound",
        executionId: "exec-999",
        latencyMs: 42,
      },
    })
  })
})

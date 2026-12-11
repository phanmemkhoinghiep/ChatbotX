import { smartDelayStatuses, smartDelayTypes } from "@chatbotx.io/database/partials"
import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  findById: vi.fn(),
  claimForRun: vi.fn(),
  cancelConversationTimeouts: vi.fn(),
  detectConversationAndContactInbox: vi.fn(),
  findLastByConversation: vi.fn(),
  updateBotEnabled: vi.fn(),
  findTimeoutConfigById: vi.fn(),
  enqueue: vi.fn(),
  findWorkspaceById: vi.fn(),
  findRunnableDefaultReplyFlow: vi.fn(),
  enqueueDefaultReplyFlow: vi.fn(),
  emit: vi.fn(),
}))

vi.mock("@chatbotx.io/business/smart-delay", () => ({
  smartDelayService: {
    findById: mocks.findById,
    claimForRun: mocks.claimForRun,
    cancelConversationTimeouts: mocks.cancelConversationTimeouts,
  },
}))
vi.mock("@chatbotx.io/business", () => ({
  conversationService: { updateBotEnabled: mocks.updateBotEnabled },
  workspaceService: { findById: mocks.findWorkspaceById },
}))
vi.mock("@chatbotx.io/database/repositories", () => ({
  createMessageRepository: async () => ({
    findLastByConversation: mocks.findLastByConversation,
  }),
  inboxRepository: {
    findTimeoutConfigById: mocks.findTimeoutConfigById,
  },
}))
vi.mock("@chatbotx.io/automated-response", () => ({
  automatedResponseService: { enqueue: mocks.enqueue },
}))
vi.mock("@chatbotx.io/event-bus", () => ({
  emit: mocks.emit,
}))
vi.mock("../src/lib/db", () => ({
  detectConversationAndContactInbox: mocks.detectConversationAndContactInbox,
}))
vi.mock("../src/lib/logger", () => ({
  logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() },
}))
vi.mock("../src/integration/handlers/automated-response/default-reply", () => ({
  findRunnableDefaultReplyFlow: mocks.findRunnableDefaultReplyFlow,
  enqueueDefaultReplyFlow: mocks.enqueueDefaultReplyFlow,
}))
vi.mock("../src/integration/handlers/smart-delay", () => ({
  requeueClaimedRunOrLog: vi.fn(),
}))

const { runHumanReplyTimeoutResume, runChannelTotalTimeoutResume } =
  await import("../src/integration/handlers/channel-timeout-resume")

const triggerDate = new Date("2026-12-10T07:00:00.000Z")
const pastDue = new Date("2026-12-10T07:01:00.000Z")

describe("channel timeout resume handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.claimForRun.mockResolvedValue(true)
    mocks.cancelConversationTimeouts.mockResolvedValue(1)
    mocks.findLastByConversation.mockResolvedValue([])
    mocks.updateBotEnabled.mockResolvedValue(undefined)
    mocks.enqueue.mockResolvedValue(true)
    mocks.enqueueDefaultReplyFlow.mockResolvedValue(undefined)
    mocks.emit.mockResolvedValue(undefined)
  })

  test("runHumanReplyTimeoutResume enables bot and hands off to AI when human did not reply", async () => {
    mocks.findById.mockResolvedValueOnce({
      id: "sd-human-1",
      type: smartDelayTypes.enum.humanReplyTimeout,
      status: smartDelayStatuses.enum.scheduled,
      triggerAt: pastDue,
      createdAt: triggerDate,
      workspaceId: "ws-1",
      conversationId: "conv-1",
      contactInboxId: "ci-1",
      flowId: "flow-default",
      stepId: "msg-1",
      metadata: {
        triggerMessageId: "msg-1",
        triggerMessageCreatedAt: triggerDate.toISOString(),
        triggerMessageText: "Xin chao",
        totalTimeoutSmartDelayId: "sd-total-1",
      },
    })
    mocks.detectConversationAndContactInbox.mockResolvedValueOnce({
      conversation: {
        id: "conv-1",
        workspaceId: "ws-1",
        botEnabled: false,
        awaitingHumanReplyClosedAt: null,
        adminRepliedAt: null,
      },
      contactInbox: { id: "ci-1", inboxId: "inbox-1", channel: "webchat" },
    })
    mocks.findTimeoutConfigById.mockResolvedValueOnce({
      id: "inbox-1",
      aiTimeoutSeconds: 45,
      timeoutDefaultReplyFlowId: "flow-default",
    })

    await runHumanReplyTimeoutResume({ smartDelayId: "sd-human-1" })

    expect(mocks.claimForRun).toHaveBeenCalledWith({
      id: "sd-human-1",
      to: "completed",
      observedTriggerAt: pastDue,
    })
    expect(mocks.updateBotEnabled).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      ids: ["conv-1"],
      botEnabled: true,
      botResumeAt: null,
    })
    expect(mocks.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: "conv-1",
        messageId: "msg-1",
        skipSmartDelay: true,
        aiTimeoutMs: 45_000,
        deferDefaultReplyToTotalTimeout: true,
        totalTimeoutSmartDelayId: "sd-total-1",
        timeoutDefaultReplyFlowId: "flow-default",
      }),
    )
  })

  test("runChannelTotalTimeoutResume sends default reply flow when neither human nor AI answered", async () => {
    mocks.findById.mockResolvedValueOnce({
      id: "sd-total-1",
      type: smartDelayTypes.enum.channelTotalTimeout,
      status: smartDelayStatuses.enum.scheduled,
      triggerAt: pastDue,
      createdAt: triggerDate,
      workspaceId: "ws-1",
      conversationId: "conv-1",
      contactInboxId: "ci-1",
      flowId: "flow-default",
      stepId: "msg-1",
      metadata: {
        triggerMessageId: "msg-1",
        triggerMessageCreatedAt: triggerDate.toISOString(),
      },
    })
    mocks.detectConversationAndContactInbox.mockResolvedValueOnce({
      conversation: {
        id: "conv-1",
        workspaceId: "ws-1",
        botEnabled: true,
        awaitingHumanReplyClosedAt: null,
        adminRepliedAt: null,
      },
      contactInbox: { id: "ci-1", inboxId: "inbox-1", channel: "messenger" },
    })
    mocks.findTimeoutConfigById.mockResolvedValueOnce({
      id: "inbox-1",
      timeoutDefaultReplyFlowId: "flow-default",
    })
    mocks.findWorkspaceById.mockResolvedValueOnce({
      id: "ws-1",
      defaultReply: null,
    })
    mocks.findRunnableDefaultReplyFlow.mockResolvedValueOnce({
      id: "flow-default",
    })

    await runChannelTotalTimeoutResume({ smartDelayId: "sd-total-1" })

    expect(mocks.enqueueDefaultReplyFlow).toHaveBeenCalledWith(
      expect.objectContaining({
        flowId: "flow-default",
        conversationId: "conv-1",
        contactInboxId: "ci-1",
        triggerMessageId: "msg-1",
      }),
    )
  })

  test("runChannelTotalTimeoutResume cancels when AI or human already replied", async () => {
    mocks.findById.mockResolvedValueOnce({
      id: "sd-total-1",
      type: smartDelayTypes.enum.channelTotalTimeout,
      status: smartDelayStatuses.enum.scheduled,
      triggerAt: pastDue,
      createdAt: triggerDate,
      workspaceId: "ws-1",
      conversationId: "conv-1",
      contactInboxId: "ci-1",
      flowId: "flow-default",
      stepId: "msg-1",
      metadata: {
        triggerMessageId: "msg-1",
        triggerMessageCreatedAt: triggerDate.toISOString(),
      },
    })
    mocks.detectConversationAndContactInbox.mockResolvedValueOnce({
      conversation: {
        id: "conv-1",
        workspaceId: "ws-1",
        botEnabled: true,
        awaitingHumanReplyClosedAt: null,
        adminRepliedAt: null,
      },
      contactInbox: { id: "ci-1", inboxId: "inbox-1", channel: "messenger" },
    })
    mocks.findLastByConversation.mockResolvedValueOnce([
      {
        id: "msg-ai-1",
        senderType: "bot",
        deletedAt: null,
        sendError: null,
        createdAt: new Date("2026-12-10T07:00:35.000Z"),
      },
    ])

    await runChannelTotalTimeoutResume({ smartDelayId: "sd-total-1" })

    expect(mocks.claimForRun).toHaveBeenCalledWith({
      id: "sd-total-1",
      to: "canceled",
      observedTriggerAt: pastDue,
    })
    expect(mocks.enqueueDefaultReplyFlow).not.toHaveBeenCalled()
  })
})

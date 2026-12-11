import { beforeEach, describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  isWorkspaceMember: vi.fn(),
  findWorkspaceMemberUserByEmail: vi.fn(),
  list: vi.fn(),
  listDistinctWorkflows: vi.fn(),
  getEvaluationSummary: vi.fn(),
  getUserSummaryById: vi.fn(),
}))

vi.mock("@chatbotx.io/database/repositories", () => ({
  n8nInteractionLogRepository: mocks,
}))

const { n8nInteractionLogService } = await import("../src/n8n-log/service")

describe("n8nInteractionLogService", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.insert.mockImplementation(async (row) => ({
      id: "log-1",
      createdAt: new Date("2026-12-10T10:00:00Z"),
      ...row,
    }))
  })

  test("preserves verified workspace userId and truncates oversized content", async () => {
    mocks.isWorkspaceMember.mockResolvedValue(true)
    const longText = "a".repeat(4050)

    const result = await n8nInteractionLogService.record({
      workspaceId: "ws-1",
      userId: "agent-1",
      senderType: "user",
      direction: "outbound",
      channel: "api",
      workflowName: "gmail-reply",
      action: "send_reply",
      content: `  ${longText}  `,
    })

    expect(mocks.isWorkspaceMember).toHaveBeenCalledWith("ws-1", "agent-1")
    expect(mocks.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        workspaceId: "ws-1",
        userId: "agent-1",
        workflowName: "gmail-reply",
        content: `${"a".repeat(4000)}...`,
      }),
    )
    expect(result.userId).toBe("agent-1")
  })

  test("resolves userId from userEmail when userId is omitted", async () => {
    mocks.findWorkspaceMemberUserByEmail.mockResolvedValue("agent-2")

    const result = await n8nInteractionLogService.record({
      workspaceId: "ws-1",
      userEmail: "phanmemkhoinghiep@gmail.com",
      senderType: "user",
      direction: "outbound",
      channel: "email_gmail",
      action: "gmail_reply",
      content: "Đã gửi phản hồi email",
    })

    expect(mocks.findWorkspaceMemberUserByEmail).toHaveBeenCalledWith(
      "ws-1",
      "phanmemkhoinghiep@gmail.com",
    )
    expect(result.userId).toBe("agent-2")
  })

  test("drops spoofed/non-member userId into metadata without failing insert", async () => {
    mocks.isWorkspaceMember.mockResolvedValue(false)

    const result = await n8nInteractionLogService.record({
      workspaceId: "ws-1",
      userId: "foreign-user-999",
      senderType: "user",
      direction: "inbound",
      action: "api_receive_message",
      content: "Hello",
    })

    expect(result.userId).toBeNull()
    expect(result.metadata).toEqual({ unresolvedUserId: "foreign-user-999" })
  })

  test("recordBestEffort swallows unexpected errors and returns null", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    mocks.insert.mockRejectedValueOnce(new Error("db unavailable"))

    const result = await n8nInteractionLogService.recordBestEffort({
      workspaceId: "ws-1",
      direction: "workflow",
      action: "trigger_n8n_event",
    })

    expect(result).toBeNull()
    expect(spy).toHaveBeenCalledTimes(1)
    spy.mockRestore()
  })
})

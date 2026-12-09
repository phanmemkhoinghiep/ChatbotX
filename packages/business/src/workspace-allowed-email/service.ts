import type { WorkspaceMemberPermissions } from "@chatbotx.io/database/partials"
import { workspaceAllowedEmailRepository } from "@chatbotx.io/database/repositories"
import { isAdminEmail } from "../admin-emails"
import { userService } from "../user/service"
import { workspaceMemberService } from "../workspace-member/service"

export const STAFF_ONLY_PERMISSIONS: WorkspaceMemberPermissions = {
  superAdmin: false,
  analytics: false,
  flows: false,
  broadcast: false,
  ecommerce: false,
  contacts: false,
  onlyAssignedContacts: true,
  emailAndPhone: true,
}

export function normalizeAllowedEmail(email: string): string {
  return email.trim().toLowerCase()
}

export const workspaceAllowedEmailService = {
  async listByWorkspace(workspaceId: string) {
    return await workspaceAllowedEmailRepository.listByWorkspace(workspaceId)
  },

  async add(input: { workspaceId: string; email: string; addedBy?: string }) {
    const normalizedEmail = normalizeAllowedEmail(input.email)
    const entry = await workspaceAllowedEmailRepository.add({
      workspaceId: input.workspaceId,
      email: normalizedEmail,
      addedBy: input.addedBy ?? null,
    })

    const existingUsers = await userService.findManyByEmail(normalizedEmail)
    for (const user of existingUsers) {
      await this.syncUserMemberships({
        userId: user.id,
        email: normalizedEmail,
      })
    }

    return entry
  },

  async remove(input: { workspaceId: string; id: string }) {
    const deleted = await workspaceAllowedEmailRepository.remove(input)
    if (deleted) {
      const normalizedEmail = normalizeAllowedEmail(deleted.email)
      const existingUsers = await userService.findManyByEmail(normalizedEmail)
      for (const user of existingUsers) {
        await this.syncUserMemberships({
          userId: user.id,
          email: normalizedEmail,
        })
      }
    }
    return deleted
  },

  async isEmailAllowed(input: {
    workspaceId: string
    email: string | null | undefined
  }): Promise<boolean> {
    if (!input.email) {
      return false
    }
    if (isAdminEmail(input.email)) {
      return true
    }

    return await workspaceAllowedEmailRepository.isEmailAllowedInWorkspace({
      workspaceId: input.workspaceId,
      email: normalizeAllowedEmail(input.email),
    })
  },

  /**
   * Whether `email` is permitted to sign in at all: either an admin email from
   * env (`ADMIN_EMAILS` / `PLATFORM_ADMIN_EMAIL`) or present in at least one
   * workspace's email whitelist.
   */
  async isEmailAllowedAnywhere(
    email: string | null | undefined,
  ): Promise<boolean> {
    if (!email) {
      return false
    }
    if (isAdminEmail(email)) {
      return true
    }

    return await workspaceAllowedEmailRepository.isEmailAllowedAnywhere(
      normalizeAllowedEmail(email),
    )
  },

  /**
   * Ensures a non-admin user is a member (with staff-only permissions) of
   * every workspace that whitelists their email, and removes memberships for
   * workspaces they are no longer whitelisted in (preserving owned workspaces).
   */
  async syncUserMemberships(input: {
    userId: string
    email: string | null | undefined
  }): Promise<void> {
    if (!input.email || isAdminEmail(input.email)) {
      return
    }

    const normalizedEmail = normalizeAllowedEmail(input.email)
    const [allowedWorkspaceIds, existingMemberships] = await Promise.all([
      workspaceAllowedEmailRepository.listWorkspaceIdsByEmail(normalizedEmail),
      workspaceMemberService.listByUserIdUncached({ userId: input.userId }),
    ])

    const allowedSet = new Set(allowedWorkspaceIds)
    const existingSet = new Set(
      existingMemberships.map((member) => member.workspaceId),
    )

    for (const workspaceId of allowedSet) {
      if (!existingSet.has(workspaceId)) {
        await workspaceMemberService.create({
          data: {
            workspaceId,
            userId: input.userId,
            role: "agent",
            permissions: { ...STAFF_ONLY_PERMISSIONS },
          },
        })
      }
    }

    for (const member of existingMemberships) {
      if (
        member.workspace.ownerId !== input.userId &&
        !allowedSet.has(member.workspaceId)
      ) {
        await workspaceMemberService.delete({
          id: member.id,
          workspaceId: member.workspaceId,
        })
      }
    }
  },
}

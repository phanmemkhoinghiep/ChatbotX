import { and, type DatabaseClient, db, desc, eq } from "../../client"
import { workspaceAllowedEmailModel } from "../../schema"

export const workspaceAllowedEmailRepository = {
  async listByWorkspace(workspaceId: string, tx: DatabaseClient = db) {
    return await tx
      .select({
        id: workspaceAllowedEmailModel.id,
        workspaceId: workspaceAllowedEmailModel.workspaceId,
        email: workspaceAllowedEmailModel.email,
        addedBy: workspaceAllowedEmailModel.addedBy,
        createdAt: workspaceAllowedEmailModel.createdAt,
      })
      .from(workspaceAllowedEmailModel)
      .where(eq(workspaceAllowedEmailModel.workspaceId, workspaceId))
      .orderBy(desc(workspaceAllowedEmailModel.createdAt))
  },

  async add(
    input: { workspaceId: string; email: string; addedBy?: string | null },
    tx: DatabaseClient = db,
  ) {
    const [inserted] = await tx
      .insert(workspaceAllowedEmailModel)
      .values({
        workspaceId: input.workspaceId,
        email: input.email,
        addedBy: input.addedBy ?? null,
      })
      .onConflictDoNothing({
        target: [
          workspaceAllowedEmailModel.workspaceId,
          workspaceAllowedEmailModel.email,
        ],
      })
      .returning()

    if (inserted) {
      return inserted
    }

    const [existing] = await tx
      .select()
      .from(workspaceAllowedEmailModel)
      .where(
        and(
          eq(workspaceAllowedEmailModel.workspaceId, input.workspaceId),
          eq(workspaceAllowedEmailModel.email, input.email),
        ),
      )
      .limit(1)

    return existing
  },

  async remove(
    input: { workspaceId: string; id: string },
    tx: DatabaseClient = db,
  ) {
    const [deleted] = await tx
      .delete(workspaceAllowedEmailModel)
      .where(
        and(
          eq(workspaceAllowedEmailModel.id, input.id),
          eq(workspaceAllowedEmailModel.workspaceId, input.workspaceId),
        ),
      )
      .returning()

    return deleted ?? null
  },

  async isEmailAllowedInWorkspace(
    input: { workspaceId: string; email: string },
    tx: DatabaseClient = db,
  ): Promise<boolean> {
    const [row] = await tx
      .select({ id: workspaceAllowedEmailModel.id })
      .from(workspaceAllowedEmailModel)
      .where(
        and(
          eq(workspaceAllowedEmailModel.workspaceId, input.workspaceId),
          eq(workspaceAllowedEmailModel.email, input.email),
        ),
      )
      .limit(1)

    return Boolean(row)
  },

  async isEmailAllowedAnywhere(
    email: string,
    tx: DatabaseClient = db,
  ): Promise<boolean> {
    const [row] = await tx
      .select({ id: workspaceAllowedEmailModel.id })
      .from(workspaceAllowedEmailModel)
      .where(eq(workspaceAllowedEmailModel.email, email))
      .limit(1)

    return Boolean(row)
  },

  async listWorkspaceIdsByEmail(
    email: string,
    tx: DatabaseClient = db,
  ): Promise<string[]> {
    const rows = await tx
      .select({ workspaceId: workspaceAllowedEmailModel.workspaceId })
      .from(workspaceAllowedEmailModel)
      .where(eq(workspaceAllowedEmailModel.email, email))

    return rows.map((row) => row.workspaceId)
  },
}

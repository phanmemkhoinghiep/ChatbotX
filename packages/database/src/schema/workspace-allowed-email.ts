import { pgTable, text, uniqueIndex } from "drizzle-orm/pg-core"
import { bigintAsString, sharedColumns } from "../partials/shared"
import { userModel } from "./auth-user"
import { workspaceModel } from "./workspace"

export const workspaceAllowedEmailModel = pgTable(
  "WorkspaceAllowedEmail",
  {
    ...sharedColumns,
    workspaceId: bigintAsString()
      .notNull()
      .references(() => workspaceModel.id, {
        onDelete: "cascade",
        onUpdate: "cascade",
      }),
    email: text().notNull(),
    addedBy: bigintAsString().references(() => userModel.id, {
      onDelete: "set null",
      onUpdate: "cascade",
    }),
  },
  (table) => [
    uniqueIndex("WorkspaceAllowedEmail_workspaceId_email_key").using(
      "btree",
      table.workspaceId.asc().nullsLast(),
      table.email.asc().nullsLast(),
    ),
  ],
)

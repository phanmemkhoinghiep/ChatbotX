import { defineRelationsPart } from "drizzle-orm"
// biome-ignore lint/performance/noNamespaceImport: drizzle schema
import * as schema from "../schema"

export const workspaceAllowedEmailRelations = defineRelationsPart(
  schema,
  (r) => ({
    workspaceAllowedEmailModel: {
      workspace: r.one.workspaceModel({
        from: r.workspaceAllowedEmailModel.workspaceId,
        to: r.workspaceModel.id,
        optional: false,
      }),
      addedByUser: r.one.userModel({
        from: r.workspaceAllowedEmailModel.addedBy,
        to: r.userModel.id,
        optional: true,
      }),
    },
  }),
)

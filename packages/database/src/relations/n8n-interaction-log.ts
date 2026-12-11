import { defineRelationsPart } from "drizzle-orm"
// biome-ignore lint/performance/noNamespaceImport: drizzle schema
import * as schema from "../schema"

export const n8nInteractionLogRelations = defineRelationsPart(schema, (r) => ({
  n8nInteractionLogModel: {
    workspace: r.one.workspaceModel({
      from: r.n8nInteractionLogModel.workspaceId,
      to: r.workspaceModel.id,
    }),
    inbox: r.one.inboxModel({
      from: r.n8nInteractionLogModel.inboxId,
      to: r.inboxModel.id,
    }),
    contact: r.one.contactModel({
      from: r.n8nInteractionLogModel.contactId,
      to: r.contactModel.id,
    }),
    conversation: r.one.conversationModel({
      from: r.n8nInteractionLogModel.conversationId,
      to: r.conversationModel.id,
    }),
    pipelineItem: r.one.pipelineItemModel({
      from: r.n8nInteractionLogModel.pipelineItemId,
      to: r.pipelineItemModel.id,
    }),
    user: r.one.userModel({
      from: r.n8nInteractionLogModel.userId,
      to: r.userModel.id,
    }),
  },
}))

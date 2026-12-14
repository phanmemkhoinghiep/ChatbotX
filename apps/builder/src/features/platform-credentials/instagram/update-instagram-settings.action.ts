"use server"

import { platformCredentialService } from "@chatbotx.io/business"
import {
  type InstagramCredential,
  instagramUnifiedCredentialUpdateSchema,
} from "@chatbotx.io/database/partials"

import { z } from "zod"
import { authActionClient } from "@/lib/safe-action"
import { credentialScopeSchema, resolveCredentialScopedUserId } from "../scope"

export const updateInstagramSettingAction = authActionClient
  .bindArgsSchemas([credentialScopeSchema])
  .inputSchema(
    instagramUnifiedCredentialUpdateSchema.extend({
      /**
       * Loai credential: `instagram` (ung dung nhan tin) hoac
       * `instagramPublishing` (ung dung danh bai — app rieng, khong keo app
       * nhan tin xin quyen `instagram_content_publish`).
       */
      credentialType: z
        .enum(["instagram", "instagramPublishing"])
        .default("instagram"),
    }),
  )
  .action(async ({ ctx, bindArgsParsedInputs: [scope], parsedInput }) => {
    const scopedUserId = await resolveCredentialScopedUserId(ctx.user, scope)
    const config: InstagramCredential = {
      clientId: parsedInput.clientId,
      version: parsedInput.version,
      verifyToken: parsedInput.verifyToken,
      clientSecret: parsedInput.clientSecret,
      configId: parsedInput.configId,
      loginUrl: parsedInput.loginUrl,
    }

    await platformCredentialService.upsert({
      userId: scopedUserId,
      type: parsedInput.credentialType,
      config,
    })
  })

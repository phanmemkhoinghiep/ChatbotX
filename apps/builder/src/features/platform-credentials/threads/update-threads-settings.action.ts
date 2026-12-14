"use server"

import { platformCredentialService } from "@chatbotx.io/business"
import { META_APP_PURPOSE_SCOPES } from "@chatbotx.io/utils"
import {
  type ThreadsCredential,
  threadsCredentialUpdateSchema,
} from "@chatbotx.io/database/partials"
import { z } from "zod"
import { authActionClient } from "@/lib/safe-action"
import { credentialScopeSchema, resolveCredentialScopedUserId } from "../scope"

export const updateThreadsSettingAction = authActionClient
  .bindArgsSchemas([credentialScopeSchema])
  .inputSchema(
    threadsCredentialUpdateSchema.extend({
      /**
       * Loai credential: `threads` (ung dung nhan tin) hoac `threadsPublishing`
       * (ung dung danh bai — tach rieng de app nhan tin khong phai xin quyen
       * `threads_content_publish`).
       */
      credentialType: z
        .enum(["threads", "threadsPublishing"])
        .default("threads"),
    }),
  )
  .action(async ({ parsedInput, bindArgsParsedInputs: [scope], ctx }) => {
    const scopedUserId = await resolveCredentialScopedUserId(ctx.user, scope)
    // Ung dung danh bai luon xin quyen dang bai.
    const purpose =
      parsedInput.credentialType === "threadsPublishing"
        ? ("publishing" as const)
        : parsedInput.purpose
    const scopes = purpose
      ? [...META_APP_PURPOSE_SCOPES[purpose].threads]
      : undefined

    const config: ThreadsCredential = {
      clientId: parsedInput.clientId,
      version: parsedInput.version,
      verifyToken: parsedInput.verifyToken,
      clientSecret: parsedInput.clientSecret,
      purpose,
      scopes,
    }

    await platformCredentialService.upsert({
      userId: scopedUserId,
      type: parsedInput.credentialType,
      config,
    })
  })

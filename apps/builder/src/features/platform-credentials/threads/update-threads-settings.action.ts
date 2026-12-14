"use server"

import { platformCredentialService } from "@chatbotx.io/business"
import { META_APP_PURPOSE_SCOPES } from "@chatbotx.io/utils"
import {
  type ThreadsCredential,
  threadsCredentialUpdateSchema,
} from "@chatbotx.io/database/partials"
import { authActionClient } from "@/lib/safe-action"
import { credentialScopeSchema, resolveCredentialScopedUserId } from "../scope"

export const updateThreadsSettingAction = authActionClient
  .bindArgsSchemas([credentialScopeSchema])
  .inputSchema(threadsCredentialUpdateSchema)
  .action(async ({ parsedInput, bindArgsParsedInputs: [scope], ctx }) => {
    const scopedUserId = await resolveCredentialScopedUserId(ctx.user, scope)
    const scopes = parsedInput.purpose
      ? [...META_APP_PURPOSE_SCOPES[parsedInput.purpose].threads]
      : undefined

    const config: ThreadsCredential = {
      clientId: parsedInput.clientId,
      version: parsedInput.version,
      verifyToken: parsedInput.verifyToken,
      clientSecret: parsedInput.clientSecret,
      purpose: parsedInput.purpose,
      scopes,
    }

    await platformCredentialService.upsert({
      userId: scopedUserId,
      type: "threads",
      config,
    })
  })

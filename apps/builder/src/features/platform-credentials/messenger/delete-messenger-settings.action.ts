"use server"

import { platformCredentialService } from "@chatbotx.io/business"

import { z } from "zod";
import { authActionClient } from "@/lib/safe-action"
import { credentialScopeSchema, resolveCredentialScopedUserId } from "../scope"

export const deleteMessengerSettingsAction = authActionClient
  .bindArgsSchemas([credentialScopeSchema])
  .inputSchema(
    z.object({
      credentialType: z
        .enum(["messenger", "messengerAds", "messengerPublishing"])
        .default("messenger"),
    }),
  )
  .action(async ({ ctx, bindArgsParsedInputs: [scope], parsedInput }) => {
    await platformCredentialService.remove({
      userId: await resolveCredentialScopedUserId(ctx.user, scope, {
        allowWithoutEntitlement: true,
      }),
      type: parsedInput.credentialType,
    })
  })

"use server"

import { platformCredentialService } from "@chatbotx.io/business"
import { META_APP_PURPOSE_SCOPES } from "@chatbotx.io/utils"
import {
  type MessengerCredential,
  messengerCredentialUpdateSchema,
} from "@chatbotx.io/database/partials"
import { z } from "zod";
import { authActionClient } from "@/lib/safe-action"
import { credentialScopeSchema, resolveCredentialScopedUserId } from "../scope"

export const updateMessengerSettingAction = authActionClient
  .bindArgsSchemas([credentialScopeSchema])
  .inputSchema(
    messengerCredentialUpdateSchema.extend({
      /**
       * Loai credential: `messenger` (ung dung nhan tin), `messengerAds` (ung
       * dung quang cao — tach rieng de app nhan tin khong phai xin quyen ads)
       * hoac `messengerPublishing` (ung dung danh bai — chi xin quyen post).
       */
      credentialType: z
        .enum(["messenger", "messengerAds", "messengerPublishing"])
        .default("messenger"),
    }),
  )
  .action(async ({ ctx, bindArgsParsedInputs: [scope], parsedInput }) => {
    const scopedUserId = await resolveCredentialScopedUserId(ctx.user, scope)
    // Muc dich quyet dinh TAP QUYEN duoc xin: app "chi nhan tin" khong phai
    // xin `ads_management` (moi quyen la mot lan App Review rieng), app "quang
    // cao" thi khong phai xin `pages_messaging`. Ung dung DANG BAI luon xin
    // quyen dang bai — muc dich cua no la chinh danh bai.
    const purpose =
      parsedInput.credentialType === "messengerPublishing"
        ? ("publishing" as const)
        : parsedInput.purpose
    const scopes = purpose
      ? [...META_APP_PURPOSE_SCOPES[purpose].messenger]
      : undefined

    const config: MessengerCredential = {
      clientId: parsedInput.clientId,
      version: parsedInput.version,
      verifyToken: parsedInput.verifyToken,
      clientSecret: parsedInput.clientSecret,
      marketingMessagesConfigId: parsedInput.marketingMessagesConfigId,
      purpose,
      scopes,
    }

    await platformCredentialService.upsert({
      userId: scopedUserId,
      type: parsedInput.credentialType,
      config,
    })
  })

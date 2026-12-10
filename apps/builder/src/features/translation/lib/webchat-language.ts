import { inboxTranslationSettingsService } from "@chatbotx.io/business"
import {
  isSameLanguage,
  normalizeLanguageCode,
} from "@chatbotx.io/business/translation/language-policy"
import type { ConversationModel } from "@chatbotx.io/database/types"
import { updateConversationTranslationState } from "./conversation-state"
import { readConversationTranslation } from "./conversation-translation"

/**
 * Extracts and normalizes `?lang=` from a parent website URL (such as
 * `https://binhancare.vn/?lang=ko`). Returns `null` when absent or unknown.
 */
export function extractLanguageFromParentUrl(
  parentUrl: string | null | undefined,
): string | null {
  if (!parentUrl) {
    return null
  }
  try {
    const raw = new URL(parentUrl).searchParams.get("lang")
    return normalizeLanguageCode(raw)
  } catch {
    return null
  }
}

/**
 * Synchronizes the embedding website's `?lang=` query parameter onto the
 * Webchat conversation's Inbox translation state (`language` and, when the
 * guest uses a non-workspace language, `enabledOverride: true` unless an
 * agent explicitly turned translation off).
 *
 * Best-effort: never throws so Webchat message delivery cannot fail here.
 */
export async function syncWebchatParentUrlLanguage(props: {
  workspaceId: string
  workspaceLanguage: string | null | undefined
  conversation: ConversationModel
  parentUrl: string | null | undefined
}): Promise<void> {
  const detectedLang = extractLanguageFromParentUrl(props.parentUrl)
  if (!detectedLang) {
    return
  }

  try {
    if (
      typeof inboxTranslationSettingsService?.get !== "function" ||
      typeof updateConversationTranslationState !== "function"
    ) {
      return
    }

    const current = readConversationTranslation(props.conversation)
    const sameAsWorkspace =
      !!props.workspaceLanguage &&
      isSameLanguage(detectedLang, props.workspaceLanguage)

    const request: {
      language?: string
      enabledOverride?: boolean | null
    } = {}

    if (current.language !== detectedLang) {
      request.language = detectedLang
    }

    if (sameAsWorkspace) {
      if (current.enabledOverride === true) {
        request.enabledOverride = null
      }
    } else if (current.enabledOverride === null) {
      // Enable translation for non-workspace languages so the Inbox chip and
      // incoming/outgoing Gemini translation work even while botOnDuty is true.
      request.enabledOverride = true
    }

    if (
      request.language === undefined &&
      request.enabledOverride === undefined
    ) {
      return
    }

    const settings = await inboxTranslationSettingsService.get(
      props.workspaceId,
    )
    if (!settings?.enabled) {
      return
    }

    await updateConversationTranslationState({
      workspaceId: props.workspaceId,
      conversation: props.conversation,
      request,
    })
  } catch {
    // Best-effort: never block incoming Webchat messages or init.
  }
}

import { keys } from "./keys"

/**
 * Parse comma-separated admin emails from `ADMIN_EMAILS` (and `PLATFORM_ADMIN_EMAIL`
 * if set). Fails closed (empty set -> nobody is admin) when neither is configured.
 */
export function getAdminEmails(): Set<string> {
  const { ADMIN_EMAILS, PLATFORM_ADMIN_EMAIL } = keys()
  const emails = new Set<string>()
  if (ADMIN_EMAILS) {
    for (const raw of ADMIN_EMAILS.split(",")) {
      const normalized = raw.trim().toLowerCase()
      if (normalized) {
        emails.add(normalized)
      }
    }
  }
  if (PLATFORM_ADMIN_EMAIL) {
    const normalized = PLATFORM_ADMIN_EMAIL.trim().toLowerCase()
    if (normalized) {
      emails.add(normalized)
    }
  }
  return emails
}

/** Whether `email` belongs to the configured admin allowlist. */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) {
    return false
  }
  return getAdminEmails().has(email.trim().toLowerCase())
}

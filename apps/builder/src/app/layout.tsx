import { UiProvider } from "@chatbotx.io/ui"
import type { Metadata, Viewport } from "next"
import { Be_Vietnam_Pro, Cormorant_Garamond } from "next/font/google"
import { NextIntlClientProvider } from "next-intl"

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
})

const cormorant = Cormorant_Garamond({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700"],
  variable: "--font-serif",
  display: "swap",
})
import { getLocale } from "next-intl/server"
import type { ReactNode } from "react"
import { DataTableLabelsBridge } from "@/components/data-table-labels-bridge"
import { FormOptionalLabelBridge } from "@/components/form-optional-label-bridge"
import { PublicEnvScript } from "@/components/public-env-script"
import { SupportChatScript } from "@/components/support-chat-script"
import { TimezoneSync } from "@/components/timezone-sync"
import { env } from "@/env"
import { TemplateInstallIntentGuard } from "@/features/templates/components/template-install-intent-guard"
import { TenantProvider } from "@/features/tenant"
import { getTenantSettings } from "@/features/tenant/utils"
import { getDirection } from "@/i18n/direction"
import { getDomainFromHeader } from "@/lib/domain"
import { QueryProvider } from "@/lib/query/query-provider"
import { getUserTimezone } from "@/lib/timezone"
import "./globals.css"
import "./themes.css"
import { DirectionProvider } from "@chatbotx.io/ui/components/ui/direction"

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // `cover` lets the page paint under the notch/home indicator so
  // `env(safe-area-inset-*)` reports real values. Fixed mobile chrome
  // (the sidebar's edge handle, the inbox composer) relies on those insets.
  viewportFit: "cover",
}

export async function generateMetadata(): Promise<Metadata> {
  const { name, faviconUrl } = await getTenantSettings()

  return {
    title: name,
    description: name,
    icons: [
      {
        rel: "icon",
        url: faviconUrl ?? "/brand/favicon/favicon.svg",
        type: "image/svg+xml",
      },
      {
        rel: "apple-touch-icon",
        url: faviconUrl ?? "/brand/favicon/apple-touch-icon.png",
        sizes: "180x180",
      },
    ],
    manifest: "/brand/favicon/site.webmanifest",
  }
}

type Props = {
  children: ReactNode
}

export default async function RootLayout({ children }: Props) {
  const locale = await getLocale()
  const dir = getDirection(locale)
  const tenantSettings = await getTenantSettings()
  const timezone = await getUserTimezone()
  const domain = await getDomainFromHeader()
  const isBuilderDomain =
    domain === new URL(env.NEXT_PUBLIC_BUILDER_URL).hostname
  const pancakeChatPageId = env.NEXT_PUBLIC_PANCAKE_CHAT_PAGE_ID

  return (
    <html
      className={`${beVietnamPro.variable} ${cormorant.variable}`}
      dir={dir}
      lang={locale}
      suppressHydrationWarning
    >
      <head>
        <PublicEnvScript />
        {isBuilderDomain && pancakeChatPageId && (
          <SupportChatScript pageId={pancakeChatPageId} />
        )}
      </head>
      <body
        className={[
          beVietnamPro.className,
          tenantSettings.theme
            ? `theme-${tenantSettings.theme.toLowerCase()}`
            : undefined,
        ]
          .filter(Boolean)
          .join(" ")}
        suppressHydrationWarning
      >
        <TenantProvider settings={tenantSettings}>
          <DirectionProvider direction={dir}>
            <UiProvider>
              <NextIntlClientProvider>
                <FormOptionalLabelBridge>
                  <DataTableLabelsBridge>
                    <QueryProvider>
                      <TimezoneSync timezone={timezone} />
                      <TemplateInstallIntentGuard />
                      {children}
                    </QueryProvider>
                  </DataTableLabelsBridge>
                </FormOptionalLabelBridge>
              </NextIntlClientProvider>
            </UiProvider>
          </DirectionProvider>
        </TenantProvider>
      </body>
    </html>
  )
}

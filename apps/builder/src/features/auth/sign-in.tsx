"use client"

import type { SocialProvider } from "@chatbotx.io/auth/server"
import {
  Card,
  CardContent,
  CardHeader,
} from "@chatbotx.io/ui/components/ui/card"
import SSOSignIn from "@/features/auth/sso-sign-in"
import type { GenericOAuthButton } from "@/lib/auth/auth-page-options"
import { useTenantSettings } from "../tenant"
import { OAuthErrorAlert } from "./components/oauth-error-alert"
import { AcceptTermsAndPolicy, AuthHeader } from "./components/shared"

export type SignInFormProps = {
  /** Social providers configured for this tenant (own app or platform default). */
  enabledProviders?: SocialProvider[]
  genericOAuth?: GenericOAuthButton | null
  signUpAllowed?: boolean
}

export const SignInForm = ({
  enabledProviders = [],
  genericOAuth: _genericOAuth = null,
  signUpAllowed: _signUpAllowed = true,
  ...props
}: SignInFormProps) => {
  const { name, policyUrl, termsOfServiceUrl } = useTenantSettings()
  const googleEnabled = enabledProviders.includes("google")

  return (
    <div className="flex flex-col gap-6" {...props}>
      <Card>
        <CardHeader className="text-center">
          <AuthHeader title={name} />
        </CardHeader>

        <CardContent>
          <div className="grid gap-6">
            <OAuthErrorAlert />
            {googleEnabled ? <SSOSignIn providers={["google"]} /> : null}
          </div>
        </CardContent>
      </Card>

      <AcceptTermsAndPolicy
        privacyPolicy={policyUrl ?? "https://chatbotx.io/privacy/"}
        termsOfService={termsOfServiceUrl ?? "https://chatbotx.io/terms/"}
      />
    </div>
  )
}

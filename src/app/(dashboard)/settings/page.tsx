import { ProtectedRoute } from "@/components/auth/protected-route"
import { SessionTokens } from "@/components/settings/session-tokens"

export default function SettingsPage() {
  return (
    <ProtectedRoute>
      <div className="space-y-6 px-4 lg:px-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground">
            Dashboard sessions and the account&apos;s API tokens.
          </p>
        </div>
        <SessionTokens />
      </div>
    </ProtectedRoute>
  )
}

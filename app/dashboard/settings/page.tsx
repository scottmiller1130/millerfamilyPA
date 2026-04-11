import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Settings, CheckCircle, XCircle } from "lucide-react";

function EnvCheck({ label, envVar, hint }: { label: string; envVar: string; hint: string }) {
  const isSet = !!(process.env[envVar]);
  return (
    <div className="flex items-start justify-between py-3 border-b border-border last:border-0">
      <div>
        <p className="text-sm font-medium text-zinc-200">{label}</p>
        <p className="text-xs text-muted mt-0.5">{hint}</p>
        <code className="text-xs text-zinc-500">{envVar}</code>
      </div>
      <div className="flex items-center gap-1.5 mt-0.5">
        {isSet ? (
          <>
            <CheckCircle className="h-4 w-4 text-emerald-400" />
            <span className="text-xs text-emerald-400">Configured</span>
          </>
        ) : (
          <>
            <XCircle className="h-4 w-4 text-red-400" />
            <span className="text-xs text-red-400">Not set</span>
          </>
        )}
      </div>
    </div>
  );
}

export default async function SettingsPage() {
  const session = await getServerSession(authOptions);

  const integrations = [
    {
      label: "Anthropic (Claude API)",
      envVar: "ANTHROPIC_API_KEY",
      hint: "Powers the AI assistant. Get from console.anthropic.com",
    },
    {
      label: "Google Client ID",
      envVar: "GOOGLE_CLIENT_ID",
      hint: "Required for Gmail and Google Calendar access",
    },
    {
      label: "Google Client Secret",
      envVar: "GOOGLE_CLIENT_SECRET",
      hint: "Required for Gmail and Google Calendar access",
    },
    {
      label: "Slack Bot Token",
      envVar: "SLACK_BOT_TOKEN",
      hint: "Required for family Slack access. Format: xoxb-...",
    },
  ];

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="max-w-2xl">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <Settings className="h-5 w-5 text-accent" />
          <h1 className="text-lg font-semibold text-white">Settings</h1>
        </div>

        {/* Account */}
        <div className="rounded-xl border border-border bg-surface-2 p-4 mb-4">
          <h2 className="text-sm font-semibold text-white mb-3">Account</h2>
          <div className="flex items-center gap-3">
            {session?.user?.image && (
              <img
                src={session.user.image}
                alt={session.user.name || ""}
                className="h-10 w-10 rounded-full"
              />
            )}
            <div>
              <p className="text-sm font-medium text-zinc-200">{session?.user?.name}</p>
              <p className="text-xs text-muted">{session?.user?.email}</p>
            </div>
          </div>
          {session?.error === "RefreshAccessTokenError" && (
            <div className="mt-3 rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-300">
              Your Google session expired. Please sign out and sign back in to re-authorize.
            </div>
          )}
        </div>

        {/* Integrations status */}
        <div className="rounded-xl border border-border bg-surface-2 p-4 mb-4">
          <h2 className="text-sm font-semibold text-white mb-1">Integrations</h2>
          <p className="text-xs text-muted mb-3">
            Configure in your <code className="bg-surface-3 px-1 rounded">.env.local</code> file
          </p>
          {integrations.map((i) => (
            <EnvCheck key={i.envVar} {...i} />
          ))}
        </div>

        {/* Cost info */}
        <div className="rounded-xl border border-border bg-surface-2 p-4 mb-4">
          <h2 className="text-sm font-semibold text-white mb-2">Cost Optimization</h2>
          <div className="space-y-2 text-xs text-zinc-400">
            <p>This app is designed to be cheap to run:</p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li><strong className="text-zinc-300">Smart routing:</strong> Simple queries use Claude Haiku (~5x cheaper)</li>
              <li><strong className="text-zinc-300">Prompt caching:</strong> System prompt cached — saves ~90% on repeat calls</li>
              <li><strong className="text-zinc-300">Briefing cache:</strong> Daily briefing generated once, cached in SQLite all day</li>
              <li><strong className="text-zinc-300">Tool efficiency:</strong> Only fetches what&apos;s needed per request</li>
            </ul>
            <p className="mt-2 text-muted">
              Estimated cost for typical family usage: <strong className="text-zinc-300">$2–8/month</strong>
            </p>
          </div>
        </div>

        {/* System info */}
        <div className="rounded-xl border border-border bg-surface-2 p-4">
          <h2 className="text-sm font-semibold text-white mb-2">System</h2>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Node.js</span>
              <span className="text-zinc-300">{process.version}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Database</span>
              <span className="text-zinc-300">SQLite (local)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">AI Models</span>
              <span className="text-zinc-300">claude-sonnet-4-6 / claude-haiku-4-5</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

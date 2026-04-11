import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { LoginButton } from "@/components/LoginButton";
import { Sparkles, Mail, Calendar, Hash, Zap } from "lucide-react";

export default async function LoginPage() {
  const session = await getServerSession(authOptions);
  if (session) redirect("/dashboard");

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-0 px-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent mb-4">
            <Sparkles className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">Miller Family PA</h1>
          <p className="text-sm text-muted mt-1">Your personal executive assistant</p>
        </div>

        {/* Features */}
        <div className="mb-8 rounded-xl border border-border bg-surface-2 p-4 space-y-3">
          {[
            { icon: Mail, label: "Manage Gmail", color: "text-blue-400" },
            { icon: Calendar, label: "Control Google Calendar", color: "text-emerald-400" },
            { icon: Hash, label: "Family Slack updates", color: "text-purple-400" },
            { icon: Zap, label: "AI-powered briefings", color: "text-amber-400" },
          ].map(({ icon: Icon, label, color }) => (
            <div key={label} className="flex items-center gap-3 text-sm text-zinc-300">
              <Icon className={`h-4 w-4 ${color} flex-shrink-0`} />
              {label}
            </div>
          ))}
        </div>

        {/* Sign in */}
        <LoginButton />

        <p className="mt-4 text-center text-xs text-muted">
          Runs locally on your Mac Mini. Your data stays yours.
        </p>
      </div>
    </div>
  );
}

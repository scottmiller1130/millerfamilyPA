import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { format } from "date-fns";
import { DailyBriefing } from "@/components/DailyBriefing";
import { CalendarView } from "@/components/CalendarView";
import { EmailList } from "@/components/EmailList";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  const name = session?.user?.name?.split(" ")[0] || "there";
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Top bar */}
      <div className="flex items-center justify-between border-b border-border bg-surface-1 px-6 py-3 flex-shrink-0">
        <div>
          <h1 className="text-base font-semibold text-white">
            {greeting}, {name}
          </h1>
          <p className="text-xs text-muted">{format(new Date(), "EEEE, MMMM d, yyyy")}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Live
          </span>
        </div>
      </div>

      {/* Main grid */}
      <div className="flex-1 overflow-hidden grid grid-cols-3 gap-0">
        {/* Left: Briefing */}
        <div className="border-r border-border overflow-hidden flex flex-col p-4">
          <DailyBriefing />
        </div>

        {/* Center: Calendar */}
        <div className="border-r border-border overflow-hidden flex flex-col p-4">
          <CalendarView />
        </div>

        {/* Right: Email */}
        <div className="overflow-hidden flex flex-col">
          <EmailList />
        </div>
      </div>
    </div>
  );
}

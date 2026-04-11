import { CalendarView } from "@/components/CalendarView";
import { ChatInterface } from "@/components/ChatInterface";

export default function CalendarPage() {
  return (
    <div className="flex h-full">
      {/* Calendar */}
      <div className="flex-1 overflow-hidden flex flex-col border-r border-border p-4">
        <CalendarView />
      </div>

      {/* PA Chat panel */}
      <div className="w-96 flex-shrink-0 flex flex-col">
        <div className="border-b border-border bg-surface-1 px-4 py-3 flex-shrink-0">
          <p className="text-xs font-medium text-zinc-400">Ask your PA</p>
          <p className="text-xs text-muted">Schedule, reschedule, find open slots</p>
        </div>
        <div className="flex-1 overflow-hidden">
          <ChatInterface initialMessage="What does my calendar look like this week?" />
        </div>
      </div>
    </div>
  );
}

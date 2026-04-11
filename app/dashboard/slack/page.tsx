import { SlackFeed } from "@/components/SlackFeed";
import { ChatInterface } from "@/components/ChatInterface";

export default function SlackPage() {
  return (
    <div className="flex h-full">
      {/* Slack feed */}
      <div className="flex-1 overflow-hidden flex flex-col border-r border-border">
        <SlackFeed />
      </div>

      {/* PA Chat */}
      <div className="w-96 flex-shrink-0 flex flex-col">
        <div className="border-b border-border bg-surface-1 px-4 py-3 flex-shrink-0">
          <p className="text-xs font-medium text-zinc-400">Ask your PA</p>
          <p className="text-xs text-muted">Summarize, draft replies, check activity</p>
        </div>
        <div className="flex-1 overflow-hidden">
          <ChatInterface initialMessage="What's been happening in family Slack today?" />
        </div>
      </div>
    </div>
  );
}

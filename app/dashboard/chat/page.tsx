import { ChatInterface } from "@/components/ChatInterface";

export default function ChatPage() {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border bg-surface-1 px-6 py-3 flex-shrink-0">
        <h1 className="text-base font-semibold text-white">Assistant</h1>
        <p className="text-xs text-muted">Chat with your PA — email, calendar, Slack, anything</p>
      </div>
      <div className="flex-1 overflow-hidden">
        <ChatInterface />
      </div>
    </div>
  );
}

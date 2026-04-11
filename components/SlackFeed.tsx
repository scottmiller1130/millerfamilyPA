"use client";

import { useState, useEffect } from "react";
import { Hash, Send, RefreshCw, AlertCircle, ChevronDown } from "lucide-react";
import { cn, formatRelativeTime, getInitials } from "@/lib/utils";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { SlackChannel, SlackMessage } from "@/types";

export function SlackFeed() {
  const [channels, setChannels] = useState<SlackChannel[]>([]);
  const [selectedChannel, setSelectedChannel] = useState<SlackChannel | null>(null);
  const [messages, setMessages] = useState<SlackMessage[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState("");
  const [newMessage, setNewMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [showChannelList, setShowChannelList] = useState(false);

  async function fetchChannels() {
    setLoadingChannels(true);
    setError("");
    try {
      const res = await fetch("/api/slack?action=channels");
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setChannels(data.channels || []);
      if (data.channels?.length > 0 && !selectedChannel) {
        setSelectedChannel(data.channels[0]);
      }
    } catch {
      setError("Couldn't load Slack. Check your bot token.");
    } finally {
      setLoadingChannels(false);
    }
  }

  async function fetchMessages(channelId: string) {
    setLoadingMessages(true);
    try {
      const res = await fetch(`/api/slack?action=messages&channelId=${channelId}&limit=30`);
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setMessages(data.messages || []);
    } catch {
      setMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  }

  useEffect(() => {
    fetchChannels();
  }, []);

  useEffect(() => {
    if (selectedChannel) fetchMessages(selectedChannel.id);
  }, [selectedChannel]);

  async function handleSend() {
    if (!newMessage.trim() || !selectedChannel || sending) return;
    setSending(true);
    try {
      const res = await fetch("/api/slack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId: selectedChannel.id, text: newMessage }),
      });
      if (!res.ok) throw new Error("Failed");
      setNewMessage("");
      await fetchMessages(selectedChannel.id);
    } catch {
      setError("Failed to send message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Hash className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-semibold text-white">
              {process.env.NEXT_PUBLIC_SLACK_WORKSPACE_NAME || "Family Slack"}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => selectedChannel && fetchMessages(selectedChannel.id)}
            className="h-7 w-7 p-0"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loadingMessages && "animate-spin")} />
          </Button>
        </div>

        {/* Channel selector */}
        <div className="relative mt-2">
          <button
            onClick={() => setShowChannelList(!showChannelList)}
            className="flex w-full items-center justify-between rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-sm text-zinc-300 hover:border-subtle transition-all"
          >
            <span className="flex items-center gap-2">
              <Hash className="h-3.5 w-3.5 text-muted" />
              {selectedChannel?.name || "Select channel"}
            </span>
            <ChevronDown className={cn("h-3.5 w-3.5 text-muted transition-transform", showChannelList && "rotate-180")} />
          </button>

          {showChannelList && (
            <div className="absolute top-full left-0 right-0 z-10 mt-1 rounded-lg border border-border bg-surface-2 shadow-xl overflow-y-auto max-h-48">
              {loadingChannels ? (
                <div className="flex justify-center py-4">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                </div>
              ) : (
                channels.map((ch) => (
                  <button
                    key={ch.id}
                    onClick={() => {
                      setSelectedChannel(ch);
                      setShowChannelList(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-surface-3 transition-all",
                      selectedChannel?.id === ch.id ? "text-accent bg-accent/10" : "text-zinc-300"
                    )}
                  >
                    <Hash className="h-3.5 w-3.5 text-muted" />
                    {ch.name}
                    {ch.isPrivate && (
                      <Badge variant="muted" size="sm">Private</Badge>
                    )}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="mx-4 mt-3 flex items-center gap-2 rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          {error}
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {loadingMessages && (
          <div className="flex justify-center py-8">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          </div>
        )}

        {!loadingMessages && messages.length === 0 && !error && (
          <div className="flex flex-col items-center justify-center py-8 text-muted text-sm">
            <Hash className="h-8 w-8 mb-2 opacity-30" />
            <p>No messages yet</p>
          </div>
        )}

        {[...messages].reverse().map((msg) => (
          <div key={msg.ts} className="flex items-start gap-2.5">
            <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-surface-3 text-xs font-semibold text-zinc-300">
              {getInitials(msg.userName || msg.userId)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2 mb-0.5">
                <span className="text-sm font-semibold text-zinc-200">
                  {msg.userName || msg.userId}
                </span>
                <span className="text-xs text-muted">
                  {formatRelativeTime(new Date(parseFloat(msg.ts) * 1000).toISOString())}
                </span>
                {msg.replyCount && msg.replyCount > 0 && (
                  <Badge variant="muted" size="sm">{msg.replyCount} replies</Badge>
                )}
              </div>
              <p className="text-sm text-zinc-300 whitespace-pre-wrap break-words">
                {msg.text}
              </p>
              {msg.reactions && msg.reactions.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {msg.reactions.map((r) => (
                    <span
                      key={r.name}
                      className="inline-flex items-center gap-1 rounded-full bg-surface-3 px-2 py-0.5 text-xs text-zinc-400"
                    >
                      :{r.name}: {r.count}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Compose */}
      {selectedChannel && (
        <div className="border-t border-border px-4 py-3">
          <div className="flex items-end gap-2">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleSend()}
              placeholder={`Message #${selectedChannel.name}`}
              className="flex-1 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-zinc-200 placeholder:text-muted focus:outline-none focus:border-subtle"
            />
            <Button
              onClick={handleSend}
              disabled={!newMessage.trim() || sending}
              loading={sending}
              size="md"
              className="h-9 w-9 p-0"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

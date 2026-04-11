"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Send, Wrench, Sparkles, User, RotateCcw } from "lucide-react";
import { cn, generateId } from "@/lib/utils";
import { Button } from "@/components/ui/Button";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  toolsUsed?: string[];
  isStreaming?: boolean;
}

interface ChatInterfaceProps {
  initialMessage?: string;
  conversationId?: string;
}

const QUICK_PROMPTS = [
  "Give me my morning briefing",
  "What's on my calendar today?",
  "Show me my unread emails",
  "Any urgent emails I should know about?",
  "What's happening in family Slack?",
  "Find a 30-minute slot this week",
];

export function ChatInterface({ initialMessage, conversationId: initialConvId }: ChatInterfaceProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState(initialMessage || "");
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState(initialConvId || generateId());
  const [activeTools, setActiveTools] = useState<string[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!loading) inputRef.current?.focus();
  }, [loading]);

  const handleSubmit = useCallback(async (messageText?: string) => {
    const text = (messageText || input).trim();
    if (!text || loading) return;

    setInput("");
    setLoading(true);
    setActiveTools([]);

    const userMsg: Message = {
      id: generateId(),
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };

    const assistantMsgId = generateId();
    const assistantMsg: Message = {
      id: assistantMsgId,
      role: "assistant",
      content: "",
      timestamp: new Date().toISOString(),
      toolsUsed: [],
      isStreaming: true,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);

    abortRef.current = new AbortController();

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, conversationId }),
        signal: abortRef.current.signal,
      });

      if (!res.ok || !res.body) throw new Error("Request failed");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const data = JSON.parse(line.slice(6));

            if (data.type === "meta") {
              setConversationId(data.conversationId);
            } else if (data.type === "text") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, content: m.content + data.text }
                    : m
                )
              );
            } else if (data.type === "tool") {
              const toolName = data.name.replace(/_/g, " ");
              setActiveTools((prev) => [...new Set([...prev, toolName])]);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, toolsUsed: [...(m.toolsUsed || []), toolName] }
                    : m
                )
              );
            } else if (data.type === "done" || data.type === "error") {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, isStreaming: false } : m
                )
              );
            }
          } catch {
            // ignore parse errors
          }
        }
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: "Sorry, something went wrong. Please try again.",
                  isStreaming: false,
                }
              : m
          )
        );
      }
    } finally {
      setLoading(false);
      setActiveTools([]);
    }
  }, [input, loading, conversationId]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleReset = () => {
    setMessages([]);
    setConversationId(generateId());
    setInput("");
  };

  return (
    <div className="flex h-full flex-col">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center py-12 animate-fade-in">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/20 mb-4">
              <Sparkles className="h-7 w-7 text-accent" />
            </div>
            <h2 className="text-lg font-semibold text-white mb-1">Miller Family PA</h2>
            <p className="text-sm text-muted max-w-sm mb-8">
              Your personal assistant. Ask me anything about your email, calendar, or family Slack.
            </p>
            <div className="flex flex-wrap gap-2 justify-center max-w-lg">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => handleSubmit(prompt)}
                  className="rounded-full border border-border bg-surface-2 px-3 py-1.5 text-xs text-zinc-400 hover:bg-surface-3 hover:text-zinc-200 transition-all duration-150"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={cn(
              "flex gap-3 animate-slide-up",
              msg.role === "user" ? "flex-row-reverse" : "flex-row"
            )}
          >
            {/* Avatar */}
            <div
              className={cn(
                "flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full mt-1",
                msg.role === "user"
                  ? "bg-accent text-white"
                  : "bg-surface-3 text-accent"
              )}
            >
              {msg.role === "user" ? (
                <User className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
            </div>

            {/* Bubble */}
            <div
              className={cn(
                "max-w-[80%] rounded-2xl px-4 py-3 text-sm",
                msg.role === "user"
                  ? "bg-accent text-white rounded-tr-sm"
                  : "bg-surface-2 border border-border text-zinc-200 rounded-tl-sm"
              )}
            >
              {/* Tool usage indicators */}
              {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                <div className="flex flex-wrap gap-1 mb-2">
                  {[...new Set(msg.toolsUsed)].map((tool) => (
                    <span
                      key={tool}
                      className="inline-flex items-center gap-1 rounded-full bg-surface-3 px-2 py-0.5 text-xs text-zinc-400"
                    >
                      <Wrench className="h-2.5 w-2.5" />
                      {tool}
                    </span>
                  ))}
                </div>
              )}

              {msg.role === "assistant" ? (
                <>
                  {msg.content ? (
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      className="prose prose-invert prose-sm max-w-none prose-p:my-1 prose-ul:my-1 prose-li:my-0.5 prose-headings:text-white prose-headings:font-semibold prose-a:text-accent prose-code:bg-surface-3 prose-code:rounded prose-code:px-1 prose-pre:bg-surface-3"
                    >
                      {msg.content}
                    </ReactMarkdown>
                  ) : msg.isStreaming ? (
                    <div className="flex items-center gap-2 text-muted">
                      <span className="inline-flex gap-1">
                        {activeTools.length > 0 ? (
                          <span className="text-xs">{activeTools[activeTools.length - 1].replace(/_/g, " ")}...</span>
                        ) : (
                          <>
                            <span className="animate-pulse-soft">●</span>
                            <span className="animate-pulse-soft [animation-delay:150ms]">●</span>
                            <span className="animate-pulse-soft [animation-delay:300ms]">●</span>
                          </>
                        )}
                      </span>
                    </div>
                  ) : null}
                  {msg.isStreaming && msg.content && (
                    <span className="inline-block w-0.5 h-4 bg-accent animate-pulse ml-0.5 align-middle" />
                  )}
                </>
              ) : (
                <p className="whitespace-pre-wrap">{msg.content}</p>
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-border bg-surface-1 px-4 py-3">
        {messages.length > 0 && (
          <div className="flex justify-end mb-2">
            <button
              onClick={handleReset}
              className="flex items-center gap-1.5 text-xs text-muted hover:text-zinc-300 transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              New conversation
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask me anything — emails, calendar, Slack, schedule a meeting..."
            rows={1}
            disabled={loading}
            className="flex-1 resize-none rounded-xl border border-border bg-surface-2 px-4 py-2.5 text-sm text-zinc-200 placeholder:text-muted focus:outline-none focus:border-subtle disabled:opacity-50 max-h-32 scrollbar-thin"
            style={{ height: "auto" }}
            onInput={(e) => {
              const target = e.target as HTMLTextAreaElement;
              target.style.height = "auto";
              target.style.height = Math.min(target.scrollHeight, 128) + "px";
            }}
          />
          <Button
            onClick={() => handleSubmit()}
            disabled={!input.trim() || loading}
            loading={loading}
            size="md"
            className="flex-shrink-0 h-10"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
        <p className="mt-1.5 text-center text-xs text-muted">
          Press Enter to send · Shift+Enter for new line
        </p>
      </div>
    </div>
  );
}

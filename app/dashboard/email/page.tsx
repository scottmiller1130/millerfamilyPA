"use client";

import { useState } from "react";
import { EmailList } from "@/components/EmailList";
import { ChatInterface } from "@/components/ChatInterface";
import { X, MessageSquare, Mail } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { stripHtml, formatEmailDate } from "@/lib/utils";
import type { Email } from "@/types";

export default function EmailPage() {
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null);
  const [view, setView] = useState<"email" | "chat">("email");

  return (
    <div className="flex h-full">
      {/* Email list */}
      <div className="w-80 flex-shrink-0 border-r border-border overflow-hidden flex flex-col">
        <EmailList onSelectEmail={(e) => { setSelectedEmail(e); setView("email"); }} />
      </div>

      {/* Right panel */}
      <div className="flex-1 overflow-hidden flex flex-col">
        {/* View toggle */}
        <div className="flex items-center justify-between border-b border-border bg-surface-1 px-4 py-2 flex-shrink-0">
          <div className="flex gap-1 rounded-lg border border-border bg-surface-2 p-0.5">
            <button
              onClick={() => setView("email")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs transition-all ${
                view === "email" ? "bg-accent/20 text-accent font-medium" : "text-muted hover:text-zinc-300"
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              Email
            </button>
            <button
              onClick={() => setView("chat")}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs transition-all ${
                view === "chat" ? "bg-accent/20 text-accent font-medium" : "text-muted hover:text-zinc-300"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              PA Chat
            </button>
          </div>
        </div>

        {view === "chat" && (
          <div className="flex-1 overflow-hidden">
            <ChatInterface
              initialMessage={
                selectedEmail
                  ? `Help me with this email from ${selectedEmail.fromName}: "${selectedEmail.subject}"`
                  : undefined
              }
            />
          </div>
        )}

        {view === "email" && (
          <div className="flex-1 overflow-y-auto">
            {!selectedEmail ? (
              <div className="flex flex-col items-center justify-center h-full text-muted">
                <Mail className="h-12 w-12 mb-3 opacity-20" />
                <p className="text-sm">Select an email to read</p>
              </div>
            ) : (
              <div className="p-6 max-w-3xl">
                {/* Email header */}
                <div className="mb-6">
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <h2 className="text-lg font-semibold text-white leading-tight">
                      {selectedEmail.subject}
                    </h2>
                    <button
                      onClick={() => setSelectedEmail(null)}
                      className="text-muted hover:text-zinc-300 flex-shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-zinc-400">
                    <span>
                      <span className="font-medium text-zinc-200">{selectedEmail.fromName}</span>{" "}
                      &lt;{selectedEmail.from}&gt;
                    </span>
                    <span className="text-muted">·</span>
                    <span>{formatEmailDate(selectedEmail.date)}</span>
                  </div>
                  <div className="mt-1 text-sm text-muted">To: {selectedEmail.to}</div>
                </div>

                {/* Divider */}
                <div className="border-t border-border mb-6" />

                {/* Body */}
                <div className="text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap">
                  {selectedEmail.body
                    ? stripHtml(selectedEmail.body).slice(0, 5000)
                    : selectedEmail.snippet}
                </div>

                {/* Actions */}
                <div className="mt-6 flex gap-2">
                  <button
                    onClick={() => setView("chat")}
                    className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-zinc-300 hover:bg-surface-3 transition-all"
                  >
                    <MessageSquare className="h-4 w-4 text-accent" />
                    Ask PA to reply
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

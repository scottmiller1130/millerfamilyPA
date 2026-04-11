"use client";

import { useState, useEffect } from "react";
import { Mail, Star, Paperclip, RefreshCw, Search, AlertCircle } from "lucide-react";
import { cn, formatEmailDate, getInitials, truncate } from "@/lib/utils";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { Email } from "@/types";

interface EmailListProps {
  onSelectEmail?: (email: Email) => void;
  compact?: boolean;
}

export function EmailList({ onSelectEmail, compact = false }: EmailListProps) {
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [label, setLabel] = useState("INBOX");

  async function fetchEmails(query?: string, lbl = label) {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ action: "list", label: lbl, maxResults: "25" });
      if (query) params.set("query", query);
      const res = await fetch(`/api/email?${params}`);
      if (!res.ok) throw new Error("Failed to load emails");
      const data = await res.json();
      setEmails(data.emails || []);
    } catch {
      setError("Couldn't load emails. Check your Google connection.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchEmails();
  }, [label]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    fetchEmails(searchQuery);
  }

  function handleSelect(email: Email) {
    setSelectedId(email.id);
    onSelectEmail?.(email);
  }

  const LABELS = ["INBOX", "UNREAD", "STARRED", "SENT"] as const;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-semibold text-white">Email</h2>
            {!loading && (
              <Badge variant="muted">{emails.length}</Badge>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={() => fetchEmails(searchQuery)} className="h-7 w-7 p-0">
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>

        {/* Label filters */}
        <div className="flex gap-1 mb-3">
          {LABELS.map((l) => (
            <button
              key={l}
              onClick={() => setLabel(l)}
              className={cn(
                "rounded-full px-2.5 py-0.5 text-xs transition-all",
                label === l
                  ? "bg-accent/20 text-accent font-medium"
                  : "text-muted hover:text-zinc-300"
              )}
            >
              {l.charAt(0) + l.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        {/* Search */}
        <form onSubmit={handleSearch} className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search emails..."
            className="w-full rounded-lg border border-border bg-surface-2 py-1.5 pl-8 pr-3 text-xs text-zinc-200 placeholder:text-muted focus:outline-none focus:border-subtle"
          />
        </form>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {loading && (
          <div className="flex items-center justify-center py-12">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          </div>
        )}

        {error && (
          <div className="m-4 flex items-center gap-2 rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            {error}
          </div>
        )}

        {!loading && !error && emails.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-muted text-sm">
            <Mail className="h-8 w-8 mb-2 opacity-30" />
            <p>No emails found</p>
          </div>
        )}

        {emails.map((email) => (
          <button
            key={email.id}
            onClick={() => handleSelect(email)}
            className={cn(
              "w-full border-b border-border px-4 py-3 text-left transition-all hover:bg-surface-2",
              selectedId === email.id && "bg-surface-2 border-l-2 border-l-accent",
              !email.isRead && "bg-surface-1/60"
            )}
          >
            <div className="flex items-start gap-3">
              {/* Avatar */}
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-surface-3 text-xs font-semibold text-zinc-300 mt-0.5">
                {getInitials(email.fromName || email.from)}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span
                    className={cn(
                      "text-sm truncate",
                      !email.isRead ? "font-semibold text-white" : "text-zinc-300"
                    )}
                  >
                    {email.fromName || email.from}
                  </span>
                  <span className="flex-shrink-0 text-xs text-muted">
                    {formatEmailDate(email.date)}
                  </span>
                </div>

                <p
                  className={cn(
                    "text-xs truncate mb-1",
                    !email.isRead ? "font-medium text-zinc-200" : "text-zinc-400"
                  )}
                >
                  {email.subject}
                </p>

                {!compact && (
                  <p className="text-xs text-muted truncate">{email.snippet}</p>
                )}

                {/* Indicators */}
                <div className="flex items-center gap-1.5 mt-1">
                  {!email.isRead && (
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  )}
                  {email.isStarred && (
                    <Star className="h-3 w-3 text-amber-400 fill-amber-400" />
                  )}
                  {email.hasAttachments && (
                    <Paperclip className="h-3 w-3 text-muted" />
                  )}
                  {email.labels.includes("IMPORTANT") && (
                    <Badge variant="warning" size="sm">Important</Badge>
                  )}
                </div>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

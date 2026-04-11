"use client";

import { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Sparkles, RefreshCw, Sun } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export function DailyBriefing() {
  const [briefing, setBriefing] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [cached, setCached] = useState(false);
  const [error, setError] = useState<string>("");

  async function fetchBriefing(force = false) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/briefing${force ? "?force=true" : ""}`);
      if (!res.ok) throw new Error("Failed to fetch briefing");
      const data = await res.json();
      setBriefing(data.briefing);
      setCached(data.cached);
    } catch (e) {
      setError("Couldn't generate briefing. Check your connections.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchBriefing();
  }, []);

  return (
    <Card className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/20">
            <Sun className="h-4 w-4 text-amber-400" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">Morning Briefing</h2>
            <p className="text-xs text-muted">{format(new Date(), "EEEE, MMMM d")}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {cached && (
            <span className="text-xs text-muted">Cached</span>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => fetchBriefing(true)}
            loading={loading}
            className="h-8 w-8 p-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && !briefing && (
          <div className="flex flex-col items-center justify-center py-12 text-muted">
            <Sparkles className="h-6 w-6 mb-3 animate-pulse-soft text-accent" />
            <p className="text-sm">Generating your briefing...</p>
            <p className="text-xs mt-1 opacity-60">Checking email, calendar, and Slack</p>
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-red-500/10 border border-red-500/20 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {briefing && (
          <div className="prose prose-invert prose-sm max-w-none prose-headings:text-white prose-headings:font-semibold prose-h2:text-base prose-h2:mt-4 prose-h2:mb-2 prose-p:text-zinc-300 prose-p:my-1.5 prose-ul:my-1 prose-li:my-0.5 prose-li:text-zinc-300 prose-strong:text-white prose-a:text-accent">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {briefing}
            </ReactMarkdown>
          </div>
        )}
      </div>
    </Card>
  );
}

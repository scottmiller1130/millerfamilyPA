"use client";

import { useState, useEffect } from "react";
import { Calendar, Clock, MapPin, Users, Video, RefreshCw, AlertCircle } from "lucide-react";
import { format, isToday, isTomorrow, parseISO } from "date-fns";
import { cn, formatEventTime } from "@/lib/utils";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { CalendarEvent } from "@/types";

interface CalendarViewProps {
  compact?: boolean;
}

function groupEventsByDay(events: CalendarEvent[]): Record<string, CalendarEvent[]> {
  const groups: Record<string, CalendarEvent[]> = {};
  for (const event of events) {
    const dateKey = event.start.split("T")[0];
    if (!groups[dateKey]) groups[dateKey] = [];
    groups[dateKey].push(event);
  }
  return groups;
}

function dayLabel(dateStr: string): string {
  const date = parseISO(dateStr);
  if (isToday(date)) return "Today";
  if (isTomorrow(date)) return "Tomorrow";
  return format(date, "EEEE, MMM d");
}

function EventCard({ event }: { event: CalendarEvent }) {
  const statusColor =
    event.status === "cancelled"
      ? "opacity-50"
      : event.status === "tentative"
      ? "border-dashed"
      : "";

  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-surface-2 p-3 hover:border-subtle transition-all",
        statusColor
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <h4 className="text-sm font-medium text-zinc-200 leading-tight">{event.title}</h4>
        {event.status === "tentative" && <Badge variant="warning" size="sm">Tentative</Badge>}
        {event.status === "cancelled" && <Badge variant="danger" size="sm">Cancelled</Badge>}
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <Clock className="h-3 w-3" />
          <span>{formatEventTime(event.start, event.end, event.allDay)}</span>
        </div>

        {event.location && (
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <MapPin className="h-3 w-3" />
            <span className="truncate">{event.location}</span>
          </div>
        )}

        {event.meetLink && (
          <div className="flex items-center gap-1.5 text-xs">
            <Video className="h-3 w-3 text-emerald-400" />
            <a
              href={event.meetLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-400 hover:text-emerald-300 transition-colors"
            >
              Join Google Meet
            </a>
          </div>
        )}

        {event.attendees && event.attendees.length > 0 && (
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <Users className="h-3 w-3" />
            <span>{event.attendees.length} attendee{event.attendees.length !== 1 ? "s" : ""}</span>
            {event.attendees.slice(0, 3).map((a) => (
              <span
                key={a.email}
                className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-surface-3 text-[10px] font-medium text-zinc-300"
                title={a.name || a.email}
              >
                {(a.name || a.email)[0].toUpperCase()}
              </span>
            ))}
            {event.attendees.length > 3 && (
              <span className="text-muted">+{event.attendees.length - 3}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function CalendarView({ compact = false }: CalendarViewProps) {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState<"today" | "week">("today");

  async function fetchEvents(v = view) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/calendar?action=${v}`);
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setEvents(data.events || []);
    } catch {
      setError("Couldn't load calendar. Check your Google connection.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchEvents();
  }, [view]);

  const grouped = groupEventsByDay(events);
  const days = Object.keys(grouped).sort();

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-semibold text-white">Calendar</h2>
          {!loading && events.length > 0 && (
            <Badge variant="muted">{events.length} events</Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border bg-surface-2 p-0.5">
            {(["today", "week"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs transition-all",
                  view === v
                    ? "bg-accent/20 text-accent font-medium"
                    : "text-muted hover:text-zinc-300"
                )}
              >
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
          <Button variant="ghost" size="sm" onClick={() => fetchEvents()} className="h-7 w-7 p-0">
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto space-y-4">
        {loading && (
          <div className="flex items-center justify-center py-12">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-300">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            {error}
          </div>
        )}

        {!loading && !error && events.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-muted text-sm">
            <Calendar className="h-8 w-8 mb-2 opacity-30" />
            <p>No events {view === "today" ? "today" : "this week"}</p>
          </div>
        )}

        {days.map((day) => (
          <div key={day}>
            <div className="flex items-center gap-2 mb-2">
              <h3
                className={cn(
                  "text-xs font-semibold uppercase tracking-wider",
                  day === format(new Date(), "yyyy-MM-dd")
                    ? "text-accent"
                    : "text-muted"
                )}
              >
                {dayLabel(day)}
              </h3>
              <div className="flex-1 h-px bg-border" />
              <Badge variant="muted" size="sm">{grouped[day].length}</Badge>
            </div>
            <div className="space-y-2">
              {grouped[day].map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

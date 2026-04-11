import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { format, formatDistanceToNow, isToday, isTomorrow, isThisWeek } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelativeTime(dateString: string): string {
  try {
    const date = new Date(dateString);
    if (isToday(date)) return format(date, "h:mm a");
    if (isTomorrow(date)) return `Tomorrow ${format(date, "h:mm a")}`;
    if (isThisWeek(date)) return format(date, "EEE h:mm a");
    return format(date, "MMM d");
  } catch {
    return dateString;
  }
}

export function formatEventTime(start: string, end: string, allDay: boolean): string {
  try {
    if (allDay) return "All day";
    const startDate = new Date(start);
    const endDate = new Date(end);
    return `${format(startDate, "h:mm a")} – ${format(endDate, "h:mm a")}`;
  } catch {
    return start;
  }
}

export function formatEmailDate(dateString: string): string {
  try {
    const date = new Date(dateString);
    if (isToday(date)) return format(date, "h:mm a");
    if (isThisWeek(date)) return format(date, "EEE");
    return format(date, "MMM d");
  } catch {
    return dateString;
  }
}

export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 1) + "…";
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join("");
}

export function generateId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

// Strip HTML tags from email bodies for plain text display
export function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ============================================================
// Miller Family PA — Core Types
// ============================================================

export interface Email {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  fromName: string;
  to: string;
  date: string;
  snippet: string;
  body?: string;
  isRead: boolean;
  isStarred: boolean;
  labels: string[];
  hasAttachments: boolean;
}

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  location?: string;
  start: string;
  end: string;
  allDay: boolean;
  attendees: Array<{ email: string; name?: string; responseStatus?: string }>;
  organizer?: string;
  calendarId: string;
  calendarName?: string;
  color?: string;
  status: "confirmed" | "tentative" | "cancelled";
  meetLink?: string;
}

export interface SlackMessage {
  ts: string;
  userId: string;
  userName?: string;
  channel: string;
  channelName?: string;
  text: string;
  formattedText?: string;
  reactions?: Array<{ name: string; count: number }>;
  threadTs?: string;
  replyCount?: number;
}

export interface SlackChannel {
  id: string;
  name: string;
  isPrivate: boolean;
  topic?: string;
  memberCount?: number;
  unreadCount?: number;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  toolCalls?: ToolCall[];
}

export interface ToolCall {
  name: string;
  input: Record<string, unknown>;
  result?: unknown;
}

export interface DailyBriefing {
  date: string;
  summary: string;
  emailHighlights: BriefingItem[];
  calendarEvents: BriefingItem[];
  slackHighlights: BriefingItem[];
  actionItems: string[];
  generatedAt: string;
}

export interface BriefingItem {
  id?: string;
  title: string;
  subtitle?: string;
  detail?: string;
  priority: "high" | "medium" | "low";
  type: "email" | "calendar" | "slack" | "task";
  action?: string;
}

export interface UserPreferences {
  workHoursStart: string;  // "09:00"
  workHoursEnd: string;    // "18:00"
  timezone: string;
  briefingTime: string;    // "07:30"
  emailSignature?: string;
  displayName?: string;
}

// NextAuth session extension
declare module "next-auth" {
  interface Session {
    accessToken?: string;
    refreshToken?: string;
    error?: string;
  }
  interface JWT {
    accessToken?: string;
    refreshToken?: string;
    accessTokenExpires?: number;
    error?: string;
  }
}

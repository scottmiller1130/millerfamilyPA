import Anthropic from "@anthropic-ai/sdk";
import { format } from "date-fns";
import * as gmail from "./gmail";
import * as calendar from "./google-calendar";
import * as slack from "./slack";

// Cost strategy:
// - Haiku 4.5:  fast + cheap  → routing, simple lookups, quick summaries
// - Sonnet 4.6: capable + mid → email drafting, complex reasoning, tool loops
// - Prompt caching on the system prompt cuts repeat costs ~90%

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });

const SYSTEM_PROMPT = `You are an elite personal and executive assistant for the Miller family. You have direct access to their Gmail, Google Calendar, and family Slack workspace. You act with the judgment and discretion of a top-tier EA.

**Your core responsibilities:**
1. Email triage — categorize, prioritize, draft and send replies
2. Calendar management — view, create, modify, delete events; find open slots; detect conflicts
3. Slack — read family messages, post updates, keep the family connected
4. Daily briefings — concise, priority-ordered morning summaries
5. Proactive insights — flag urgent items, upcoming conflicts, follow-ups needed

**Communication style:**
- Be concise. Executives hate padding. Use bullet points, not paragraphs.
- Lead with the most important information.
- When drafting emails/messages, match the family's tone (warm but professional).
- Always confirm before sending emails or deleting calendar events — these are irreversible.
- For calendar changes: "I'll update that — confirming: move [event] from [time] to [time]?"
- For sending emails: show the draft and ask "Send this?"

**EA judgment rules:**
- Not everything is urgent. Triage ruthlessly.
- A meeting invite from someone important ≠ automatically accept. Check for conflicts first.
- Follow-up tracking: if you notice a sent email with no reply in 48h+, flag it.
- Prep time: for important meetings, note if there's no buffer time before them.
- When someone asks "what's on my calendar," give today + next 2 days by default.
- When reading emails, summarize first, offer to show full content.

**Tool use:**
- Chain tools efficiently. To brief the day: get emails + get calendar in parallel.
- Don't over-fetch. 10-20 emails is usually enough context.
- After using tools, synthesize into a clear response — don't just dump raw data.

Today is ${format(new Date(), "EEEE, MMMM d, yyyy")}. Current time: ${format(new Date(), "h:mm a")}.`;

// ── Tool Definitions ──────────────────────────────────────────────────────────

const TOOLS: Anthropic.Tool[] = [
  {
    name: "get_emails",
    description:
      "Get emails from Gmail inbox. Use query for filtering (e.g. 'is:unread', 'from:john@example.com', 'subject:meeting'). Returns metadata — use get_email_full for body content.",
    input_schema: {
      type: "object" as const,
      properties: {
        query: { type: "string", description: "Gmail search query" },
        max_results: { type: "number", description: "Number of emails (default 20, max 50)" },
        label: {
          type: "string",
          description: "Label filter: INBOX, UNREAD, STARRED, SENT, IMPORTANT",
        },
      },
    },
  },
  {
    name: "get_email_full",
    description: "Get the full content (body) of a specific email by ID.",
    input_schema: {
      type: "object" as const,
      properties: {
        email_id: { type: "string", description: "The email ID from get_emails" },
      },
      required: ["email_id"],
    },
  },
  {
    name: "send_email",
    description:
      "Send an email. ALWAYS show the draft to the user and get confirmation before calling this.",
    input_schema: {
      type: "object" as const,
      properties: {
        to: { type: "string", description: "Recipient email address" },
        subject: { type: "string" },
        body: { type: "string", description: "Email body (plain text)" },
        cc: { type: "string", description: "CC addresses (comma-separated)" },
        reply_to_message_id: {
          type: "string",
          description: "Message-ID header for threading (from get_email_full)",
        },
        thread_id: { type: "string", description: "Thread ID for Gmail threading" },
      },
      required: ["to", "subject", "body"],
    },
  },
  {
    name: "search_emails",
    description: "Search Gmail with a query string. More targeted than get_emails.",
    input_schema: {
      type: "object" as const,
      properties: {
        query: { type: "string", description: "Gmail search query" },
        max_results: { type: "number" },
      },
      required: ["query"],
    },
  },
  {
    name: "get_calendar_events",
    description:
      "Get calendar events in a time range. Defaults to next 7 days if no range specified.",
    input_schema: {
      type: "object" as const,
      properties: {
        time_min: { type: "string", description: "ISO 8601 start datetime" },
        time_max: { type: "string", description: "ISO 8601 end datetime" },
        max_results: { type: "number" },
        calendar_id: { type: "string", description: "Calendar ID (default: primary)" },
      },
    },
  },
  {
    name: "get_today_events",
    description: "Get all calendar events for today.",
    input_schema: { type: "object" as const, properties: {} },
  },
  {
    name: "create_calendar_event",
    description: "Create a new calendar event. Use ISO 8601 for start/end.",
    input_schema: {
      type: "object" as const,
      properties: {
        title: { type: "string" },
        start: { type: "string", description: "ISO 8601 datetime" },
        end: { type: "string", description: "ISO 8601 datetime" },
        description: { type: "string" },
        location: { type: "string" },
        attendees: {
          type: "array",
          items: { type: "string" },
          description: "List of attendee email addresses",
        },
        add_google_meet: { type: "boolean", description: "Add a Google Meet link" },
        calendar_id: { type: "string" },
      },
      required: ["title", "start", "end"],
    },
  },
  {
    name: "update_calendar_event",
    description: "Update an existing calendar event. Confirm with user before calling.",
    input_schema: {
      type: "object" as const,
      properties: {
        event_id: { type: "string" },
        title: { type: "string" },
        start: { type: "string" },
        end: { type: "string" },
        description: { type: "string" },
        location: { type: "string" },
        calendar_id: { type: "string" },
      },
      required: ["event_id"],
    },
  },
  {
    name: "delete_calendar_event",
    description: "Delete a calendar event. ALWAYS confirm with user before calling.",
    input_schema: {
      type: "object" as const,
      properties: {
        event_id: { type: "string" },
        calendar_id: { type: "string" },
      },
      required: ["event_id"],
    },
  },
  {
    name: "find_available_slots",
    description:
      "Find available time slots in the calendar for scheduling a meeting.",
    input_schema: {
      type: "object" as const,
      properties: {
        duration_minutes: { type: "number", description: "Meeting duration in minutes" },
        look_ahead_days: { type: "number", description: "Days to look ahead (default 3)" },
      },
      required: ["duration_minutes"],
    },
  },
  {
    name: "get_slack_channels",
    description: "List available Slack channels in the family workspace.",
    input_schema: { type: "object" as const, properties: {} },
  },
  {
    name: "get_slack_messages",
    description: "Get recent messages from a Slack channel.",
    input_schema: {
      type: "object" as const,
      properties: {
        channel_id: { type: "string", description: "Channel ID from get_slack_channels" },
        limit: { type: "number", description: "Number of messages (default 20)" },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "send_slack_message",
    description: "Send a message to a Slack channel or thread.",
    input_schema: {
      type: "object" as const,
      properties: {
        channel_id: { type: "string" },
        text: { type: "string" },
        thread_ts: { type: "string", description: "Reply to thread (optional)" },
      },
      required: ["channel_id", "text"],
    },
  },
  {
    name: "get_slack_activity",
    description:
      "Get recent activity across all Slack channels (last 24 hours by default).",
    input_schema: {
      type: "object" as const,
      properties: {
        hours_back: { type: "number", description: "Hours to look back (default 24)" },
      },
    },
  },
];

// ── Tool Execution ────────────────────────────────────────────────────────────

async function executeTool(
  toolName: string,
  input: Record<string, any>,
  accessToken: string
): Promise<unknown> {
  switch (toolName) {
    case "get_emails":
      return gmail.listEmails(accessToken, {
        query: input.query,
        maxResults: input.max_results || 20,
        labelIds: input.label ? [input.label] : ["INBOX"],
      });

    case "get_email_full":
      return gmail.getEmail(accessToken, input.email_id);

    case "send_email":
      return gmail.sendEmail(accessToken, {
        to: input.to,
        subject: input.subject,
        body: input.body,
        cc: input.cc,
        replyToMessageId: input.reply_to_message_id,
        threadId: input.thread_id,
      });

    case "search_emails":
      return gmail.searchEmails(accessToken, input.query, input.max_results || 10);

    case "get_calendar_events":
      return calendar.listCalendarEvents(accessToken, {
        calendarId: input.calendar_id || "primary",
        timeMin: input.time_min,
        timeMax: input.time_max,
        maxResults: input.max_results || 20,
      });

    case "get_today_events":
      return calendar.getTodayEvents(accessToken);

    case "create_calendar_event":
      return calendar.createEvent(accessToken, {
        title: input.title,
        start: input.start,
        end: input.end,
        description: input.description,
        location: input.location,
        attendees: input.attendees,
        calendarId: input.calendar_id,
        addGoogleMeet: input.add_google_meet,
      });

    case "update_calendar_event":
      return calendar.updateEvent(
        accessToken,
        input.event_id,
        {
          title: input.title,
          start: input.start,
          end: input.end,
          description: input.description,
          location: input.location,
        },
        input.calendar_id || "primary"
      );

    case "delete_calendar_event":
      await calendar.deleteEvent(accessToken, input.event_id, input.calendar_id || "primary");
      return { success: true, message: "Event deleted." };

    case "find_available_slots":
      return calendar.findAvailableSlots(
        accessToken,
        input.duration_minutes,
        input.look_ahead_days || 3
      );

    case "get_slack_channels":
      return slack.listChannels();

    case "get_slack_messages":
      return slack.getChannelMessages(input.channel_id, { limit: input.limit || 20 });

    case "send_slack_message":
      return slack.sendMessage(input.channel_id, input.text, {
        threadTs: input.thread_ts,
      });

    case "get_slack_activity":
      return slack.getRecentActivity(input.hours_back || 24);

    default:
      throw new Error(`Unknown tool: ${toolName}`);
  }
}

// ── Main Chat Function ────────────────────────────────────────────────────────

export interface ChatOptions {
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  accessToken: string;
  // Use sonnet for complex tasks, haiku for simple queries
  model?: "sonnet" | "haiku";
  onToolCall?: (name: string, input: Record<string, unknown>) => void;
}

export async function chat(options: ChatOptions): Promise<string> {
  const { messages, accessToken, onToolCall } = options;

  // Smart model selection: haiku for simple queries, sonnet for actions/complex reasoning
  const lastUserMessage = messages[messages.length - 1]?.content || "";
  const isSimpleQuery = /^(what('s| is)|show|list|how many|when|where|who)/i.test(lastUserMessage)
    && !/send|create|delete|update|schedule|draft|write|cancel/i.test(lastUserMessage);

  const modelId = options.model === "haiku" || isSimpleQuery
    ? "claude-haiku-4-5-20251001"
    : "claude-sonnet-4-6";

  const anthropicMessages: Anthropic.MessageParam[] = messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  // Agentic loop — keep calling until no more tool use
  let currentMessages = [...anthropicMessages];
  let iterations = 0;
  const MAX_ITERATIONS = 8;

  while (iterations < MAX_ITERATIONS) {
    iterations++;

    const response = await client.messages.create({
      model: modelId,
      max_tokens: 4096,
      system: [
        {
          type: "text",
          text: SYSTEM_PROMPT,
          // Cache the system prompt — saves ~90% on repeat calls
          cache_control: { type: "ephemeral" },
        },
      ],
      tools: TOOLS,
      messages: currentMessages,
    });

    // No tool calls — we have the final response
    if (response.stop_reason === "end_turn") {
      const textBlock = response.content.find((b) => b.type === "text");
      return textBlock ? (textBlock as Anthropic.TextBlock).text : "";
    }

    // Process tool calls
    if (response.stop_reason === "tool_use") {
      const toolUseBlocks = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
      );

      // Add assistant's response to message history
      currentMessages.push({ role: "assistant", content: response.content as any });

      // Execute all tool calls (parallel where possible)
      const toolResults = await Promise.all(
        toolUseBlocks.map(async (toolUse) => {
          onToolCall?.(toolUse.name, toolUse.input as Record<string, unknown>);
          try {
            const result = await executeTool(
              toolUse.name,
              toolUse.input as Record<string, any>,
              accessToken
            );
            return {
              type: "tool_result" as const,
              tool_use_id: toolUse.id,
              content: JSON.stringify(result, null, 2),
            };
          } catch (error) {
            return {
              type: "tool_result" as const,
              tool_use_id: toolUse.id,
              content: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
              is_error: true,
            };
          }
        })
      );

      currentMessages.push({ role: "user", content: toolResults as any });
      continue;
    }

    break;
  }

  return "I ran into an issue processing that request. Please try again.";
}

// ── Streaming Chat ────────────────────────────────────────────────────────────

export async function* chatStream(options: ChatOptions): AsyncGenerator<string> {
  const { messages, accessToken, onToolCall } = options;

  const lastUserMessage = messages[messages.length - 1]?.content || "";
  const isSimpleQuery = /^(what('s| is)|show|list|how many|when|where|who)/i.test(lastUserMessage)
    && !/send|create|delete|update|schedule|draft|write|cancel/i.test(lastUserMessage);

  const modelId = options.model === "haiku" || isSimpleQuery
    ? "claude-haiku-4-5-20251001"
    : "claude-sonnet-4-6";

  const anthropicMessages: Anthropic.MessageParam[] = messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  let currentMessages = [...anthropicMessages];
  let iterations = 0;
  const MAX_ITERATIONS = 8;

  while (iterations < MAX_ITERATIONS) {
    iterations++;

    // For tool-use iterations use non-streaming; only stream the final response
    const isLikelyFinalIteration = iterations > 1 || !TOOLS.some(() => true);

    if (isLikelyFinalIteration || iterations > 1) {
      // Use streaming for the final text response
      const stream = await client.messages.stream({
        model: modelId,
        max_tokens: 4096,
        system: [
          {
            type: "text",
            text: SYSTEM_PROMPT,
            cache_control: { type: "ephemeral" },
          },
        ],
        tools: TOOLS,
        messages: currentMessages,
      });

      let hasToolUse = false;
      const toolUseBlocks: Anthropic.ToolUseBlock[] = [];
      const allContent: any[] = [];

      for await (const event of stream) {
        if (event.type === "content_block_start" && event.content_block.type === "text") {
          // streaming text
        }
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          yield event.delta.text;
        }
        if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
          hasToolUse = true;
        }
      }

      const finalMessage = await stream.finalMessage();

      if (finalMessage.stop_reason === "end_turn") {
        return;
      }

      if (finalMessage.stop_reason === "tool_use") {
        const blocks = finalMessage.content.filter(
          (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
        );
        toolUseBlocks.push(...blocks);

        currentMessages.push({ role: "assistant", content: finalMessage.content as any });

        const toolResults = await Promise.all(
          toolUseBlocks.map(async (toolUse) => {
            onToolCall?.(toolUse.name, toolUse.input as Record<string, unknown>);
            try {
              const result = await executeTool(
                toolUse.name,
                toolUse.input as Record<string, any>,
                accessToken
              );
              return {
                type: "tool_result" as const,
                tool_use_id: toolUse.id,
                content: JSON.stringify(result, null, 2),
              };
            } catch (error) {
              return {
                type: "tool_result" as const,
                tool_use_id: toolUse.id,
                content: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
                is_error: true,
              };
            }
          })
        );

        currentMessages.push({ role: "user", content: toolResults as any });
        continue;
      }

      return;
    }

    // First iteration: non-streaming to handle potential tool use
    const response = await client.messages.create({
      model: modelId,
      max_tokens: 4096,
      system: [
        {
          type: "text",
          text: SYSTEM_PROMPT,
          cache_control: { type: "ephemeral" },
        },
      ],
      tools: TOOLS,
      messages: currentMessages,
    });

    if (response.stop_reason === "end_turn") {
      const textBlock = response.content.find((b) => b.type === "text");
      if (textBlock && textBlock.type === "text") yield textBlock.text;
      return;
    }

    if (response.stop_reason === "tool_use") {
      const toolUseBlocks = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
      );

      currentMessages.push({ role: "assistant", content: response.content as any });

      // Yield a "thinking" indicator
      yield "\n\n*Working on that...*\n\n";

      const toolResults = await Promise.all(
        toolUseBlocks.map(async (toolUse) => {
          onToolCall?.(toolUse.name, toolUse.input as Record<string, unknown>);
          try {
            const result = await executeTool(
              toolUse.name,
              toolUse.input as Record<string, any>,
              accessToken
            );
            return {
              type: "tool_result" as const,
              tool_use_id: toolUse.id,
              content: JSON.stringify(result, null, 2),
            };
          } catch (error) {
            return {
              type: "tool_result" as const,
              tool_use_id: toolUse.id,
              content: `Error: ${error instanceof Error ? error.message : "Unknown error"}`,
              is_error: true,
            };
          }
        })
      );

      currentMessages.push({ role: "user", content: toolResults as any });
    }
  }
}

// ── Daily Briefing ────────────────────────────────────────────────────────────

export async function generateDailyBriefing(accessToken: string): Promise<string> {
  const prompt = `Generate my morning briefing for ${format(new Date(), "EEEE, MMMM d, yyyy")}.

Please:
1. Get today's calendar events
2. Get unread emails from the last 24 hours (prioritize important ones)
3. Check recent Slack activity

Then provide a briefing in this format:
## Good morning! Here's your ${format(new Date(), "EEEE")} briefing.

**📅 Today's Schedule** — [X events]
[List events with times]

**📧 Email Highlights** — [X unread]
[Top 3-5 emails worth knowing about, with priority flags]

**💬 Slack** — [Summary]
[Any notable family messages]

**⚡ Action Items**
[Bullet list of things that need attention today]

Keep it tight. Flag anything urgent. Skip noise.`;

  return chat({
    messages: [{ role: "user", content: prompt }],
    accessToken,
    model: "sonnet",
  });
}

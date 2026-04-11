import Anthropic from "@anthropic-ai/sdk";
import { format } from "date-fns";
import * as gmail from "./gmail";
import * as calendar from "./google-calendar";
import * as slack from "./slack";

// ── Cost Architecture ─────────────────────────────────────────────────────────
//
// Plan → Execute pattern:
//
//  1. PLAN  (Sonnet, ~150 token output, cached system prompt)
//     Decides: what tools to call, can Haiku synthesize the response?
//     Cost: ~$0.001 per call (mostly cached tokens)
//
//  2. EXECUTE (Haiku, full tool loop, cached PA system prompt)
//     Runs all tool calls. Haiku is good enough for deterministic fetches.
//     Cost: ~$0.001–0.002 per call
//
//  3. SYNTHESIZE
//     - Haiku: reads, lists, summaries, briefings (~80% of queries)
//     - Sonnet: drafting emails/messages, nuanced judgment, multi-constraint scheduling
//     Cost: ~$0.001 (Haiku) or ~$0.004 (Sonnet)
//
// Per-query total:
//   Simple read query:     Sonnet plan $0.001 + Haiku exec+synth $0.001 = ~$0.002
//   Complex write query:   Sonnet plan $0.001 + Haiku exec $0.001 + Sonnet synth $0.004 = ~$0.006
//   Old approach (Sonnet throughout):  ~$0.012–0.020
//   Savings: 3–8x per query

const HAIKU = "claude-haiku-4-5-20251001";
const SONNET = "claude-sonnet-4-6";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });

// ── Planner System Prompt (Sonnet) ────────────────────────────────────────────
// Kept intentionally short — Sonnet only needs to route and instruct, not execute.
// Cached, so repeat planner calls cost almost nothing in input tokens.

const PLANNER_SYSTEM = `You are the planning layer for a personal assistant serving the Miller family. Your only job is to analyze a user request and produce a JSON execution plan.

Return ONLY valid JSON — no markdown fences, no explanation, nothing else.

Schema:
{
  "requiresTools": boolean,
  "useHaikuSynthesis": boolean,
  "instruction": string
}

Rules for requiresTools:
- false: purely conversational, no data needed (greetings, explanations, math)
- true: any request that needs email, calendar, or Slack data

Rules for useHaikuSynthesis (set to false only when the final response needs):
- Drafting a complete email or Slack message to send
- Complex scheduling with multiple competing constraints
- Nuanced advice or multi-step reasoning
- Long-form writing or editing
- Everything else: true (Haiku handles it fine)

The instruction field: a precise 1–2 sentence task for the executor.
- Name which tools to use
- Specify output format (e.g. "bullet list", "table", "plain prose")
- For reads: tell it to be concise and skip noise
- For writes: tell it to draft and ask for confirmation before acting

Today: ${format(new Date(), "EEEE, MMMM d, yyyy h:mm a")}
Available tools: get_emails, get_email_full, send_email, search_emails, get_calendar_events, get_today_events, create_calendar_event, update_calendar_event, delete_calendar_event, find_available_slots, get_slack_channels, get_slack_messages, send_slack_message, get_slack_activity`;

// ── Executor System Prompt (Haiku) ────────────────────────────────────────────
// Full PA context — Haiku needs this to act with the right tone and judgment.
// Heavily cached, so the long prompt costs almost nothing after the first call.

const EXECUTOR_SYSTEM = `You are an elite personal and executive assistant for the Miller family. You have direct access to their Gmail, Google Calendar, and family Slack workspace.

**Your responsibilities:**
- Email: triage, prioritize, draft replies, send (with confirmation)
- Calendar: view, create, modify, delete events; find open slots; detect conflicts
- Slack: read channels, post messages, surface important activity
- Briefings: concise, priority-ordered summaries

**Communication rules:**
- Be concise. Use bullet points. Lead with the most important information.
- Match the family's tone: warm but direct.
- ALWAYS confirm before sending emails or deleting events — show a draft and ask "Send this?"
- When reading emails, summarize first, offer full content on request.
- Not everything is urgent. Triage ruthlessly.

**Tool use:**
- Fetch only what's needed. 10–20 items is usually enough.
- Parallelize independent fetches (e.g. email + calendar at once).
- Synthesize into clean output — never dump raw JSON.

Today: ${format(new Date(), "EEEE, MMMM d, yyyy h:mm a")}.`;

// ── Tool Definitions ──────────────────────────────────────────────────────────

const TOOLS: Anthropic.Tool[] = [
  {
    name: "get_emails",
    description:
      "Get emails from Gmail. Use query for filtering (e.g. 'is:unread', 'from:john@example.com'). Returns metadata — use get_email_full for body.",
    input_schema: {
      type: "object" as const,
      properties: {
        query: { type: "string", description: "Gmail search query" },
        max_results: { type: "number", description: "Number of emails (default 20, max 50)" },
        label: { type: "string", description: "INBOX, UNREAD, STARRED, SENT, IMPORTANT" },
      },
    },
  },
  {
    name: "get_email_full",
    description: "Get the full body of a specific email by ID.",
    input_schema: {
      type: "object" as const,
      properties: {
        email_id: { type: "string", description: "Email ID from get_emails" },
      },
      required: ["email_id"],
    },
  },
  {
    name: "send_email",
    description: "Send an email. Show draft to user and confirm before calling.",
    input_schema: {
      type: "object" as const,
      properties: {
        to: { type: "string" },
        subject: { type: "string" },
        body: { type: "string", description: "Plain text body" },
        cc: { type: "string" },
        reply_to_message_id: { type: "string", description: "For threading" },
        thread_id: { type: "string" },
      },
      required: ["to", "subject", "body"],
    },
  },
  {
    name: "search_emails",
    description: "Search Gmail by query. More targeted than get_emails.",
    input_schema: {
      type: "object" as const,
      properties: {
        query: { type: "string" },
        max_results: { type: "number" },
      },
      required: ["query"],
    },
  },
  {
    name: "get_calendar_events",
    description: "Get calendar events in a time range. Defaults to next 7 days.",
    input_schema: {
      type: "object" as const,
      properties: {
        time_min: { type: "string", description: "ISO 8601 start datetime" },
        time_max: { type: "string", description: "ISO 8601 end datetime" },
        max_results: { type: "number" },
        calendar_id: { type: "string", description: "Default: primary" },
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
    description: "Create a new calendar event.",
    input_schema: {
      type: "object" as const,
      properties: {
        title: { type: "string" },
        start: { type: "string", description: "ISO 8601" },
        end: { type: "string", description: "ISO 8601" },
        description: { type: "string" },
        location: { type: "string" },
        attendees: { type: "array", items: { type: "string" }, description: "Email addresses" },
        add_google_meet: { type: "boolean" },
        calendar_id: { type: "string" },
      },
      required: ["title", "start", "end"],
    },
  },
  {
    name: "update_calendar_event",
    description: "Update an existing calendar event. Confirm with user first.",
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
    description: "Find open time slots for scheduling a meeting.",
    input_schema: {
      type: "object" as const,
      properties: {
        duration_minutes: { type: "number" },
        look_ahead_days: { type: "number", description: "Default: 3" },
      },
      required: ["duration_minutes"],
    },
  },
  {
    name: "get_slack_channels",
    description: "List Slack channels in the family workspace.",
    input_schema: { type: "object" as const, properties: {} },
  },
  {
    name: "get_slack_messages",
    description: "Get recent messages from a Slack channel.",
    input_schema: {
      type: "object" as const,
      properties: {
        channel_id: { type: "string", description: "From get_slack_channels" },
        limit: { type: "number", description: "Default: 20" },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "send_slack_message",
    description: "Send a Slack message to a channel or thread.",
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
    description: "Get recent activity across all Slack channels.",
    input_schema: {
      type: "object" as const,
      properties: {
        hours_back: { type: "number", description: "Default: 24" },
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
        { title: input.title, start: input.start, end: input.end, description: input.description, location: input.location },
        input.calendar_id || "primary"
      );
    case "delete_calendar_event":
      await calendar.deleteEvent(accessToken, input.event_id, input.calendar_id || "primary");
      return { success: true };
    case "find_available_slots":
      return calendar.findAvailableSlots(accessToken, input.duration_minutes, input.look_ahead_days || 3);
    case "get_slack_channels":
      return slack.listChannels();
    case "get_slack_messages":
      return slack.getChannelMessages(input.channel_id, { limit: input.limit || 20 });
    case "send_slack_message":
      return slack.sendMessage(input.channel_id, input.text, { threadTs: input.thread_ts });
    case "get_slack_activity":
      return slack.getRecentActivity(input.hours_back || 24);
    default:
      throw new Error(`Unknown tool: ${toolName}`);
  }
}

// ── Execution Plan ────────────────────────────────────────────────────────────

interface ExecutionPlan {
  requiresTools: boolean;
  useHaikuSynthesis: boolean;
  instruction: string;
}

const FALLBACK_PLAN: ExecutionPlan = {
  requiresTools: true,
  useHaikuSynthesis: true,
  instruction: "Handle the user request using available tools. Be concise.",
};

// Phase 1: Sonnet creates a lightweight plan.
// Cached system prompt + small JSON output = very cheap.
async function createPlan(
  userMessage: string,
  history: Anthropic.MessageParam[]
): Promise<ExecutionPlan> {
  try {
    // Only send recent history to keep the planning call small
    const recentHistory = history.slice(-6);

    const response = await client.messages.create({
      model: SONNET,
      max_tokens: 200, // Plans are small
      system: [
        {
          type: "text",
          text: PLANNER_SYSTEM,
          cache_control: { type: "ephemeral" }, // Cache the planner prompt
        },
      ],
      messages: [
        ...recentHistory,
        { role: "user", content: userMessage },
      ],
    });

    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") return FALLBACK_PLAN;

    // Strip any accidental markdown fences
    const raw = text.text.replace(/```json\n?|\n?```/g, "").trim();
    const plan = JSON.parse(raw) as ExecutionPlan;

    return {
      requiresTools: plan.requiresTools ?? true,
      useHaikuSynthesis: plan.useHaikuSynthesis ?? true,
      instruction: plan.instruction || FALLBACK_PLAN.instruction,
    };
  } catch {
    // Never crash — fall back to safe defaults
    return FALLBACK_PLAN;
  }
}

// Phase 2: Haiku runs the tool loop.
// Returns the complete message history (with tool results) and any final text Haiku produced.
async function runHaikuToolLoop(
  messages: Anthropic.MessageParam[],
  plan: ExecutionPlan,
  accessToken: string,
  onToolCall?: (name: string, input: Record<string, unknown>) => void
): Promise<{ messages: Anthropic.MessageParam[]; haikuFinalText: string | null }> {
  // Inject the plan instruction so Haiku knows exactly what to do
  const systemWithInstruction = [
    {
      type: "text" as const,
      text: EXECUTOR_SYSTEM,
      cache_control: { type: "ephemeral" as const }, // Cache the full PA prompt
    },
    {
      type: "text" as const,
      // This small addition tells Haiku its specific task for this request
      text: `\n\n**TASK FOR THIS REQUEST:** ${plan.instruction}`,
    },
  ];

  let currentMessages = [...messages];
  let iterations = 0;
  const MAX_ITERATIONS = 8;

  while (iterations < MAX_ITERATIONS) {
    iterations++;

    const response = await client.messages.create({
      model: HAIKU,
      max_tokens: 2048, // Haiku doesn't need 4k — keeps costs lower
      system: systemWithInstruction,
      tools: TOOLS,
      messages: currentMessages,
    });

    currentMessages.push({ role: "assistant", content: response.content as any });

    if (response.stop_reason === "end_turn") {
      const textBlock = response.content.find((b) => b.type === "text");
      const finalText = textBlock?.type === "text" ? textBlock.text : null;
      return { messages: currentMessages, haikuFinalText: finalText };
    }

    if (response.stop_reason === "tool_use") {
      const toolUseBlocks = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
      );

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

  return { messages: currentMessages, haikuFinalText: null };
}

// Phase 3 (conditional): Sonnet synthesizes when quality matters.
// Only invoked for drafting, complex reasoning, or nuanced judgment.
async function* sonnetSynthesisStream(
  messages: Anthropic.MessageParam[],
  originalInstruction: string
): AsyncGenerator<string> {
  const synthesisMessages: Anthropic.MessageParam[] = [
    ...messages,
    {
      role: "user",
      content: `Based on the data gathered above, please provide a high-quality response. Original task: ${originalInstruction}. Draft any emails/messages for confirmation before sending.`,
    },
  ];

  const stream = await client.messages.stream({
    model: SONNET,
    max_tokens: 4096,
    system: [
      {
        type: "text",
        text: EXECUTOR_SYSTEM,
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: synthesisMessages,
  });

  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      yield event.delta.text;
    }
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

export interface ChatOptions {
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  accessToken: string;
  model?: "sonnet" | "haiku";
  onToolCall?: (name: string, input: Record<string, unknown>) => void;
}

// Non-streaming chat (used internally for briefings).
// Always uses Sonnet since briefings warrant the quality.
export async function chat(options: ChatOptions): Promise<string> {
  const { messages, accessToken, onToolCall } = options;

  // Briefings and forced-sonnet calls: Sonnet throughout
  const model = options.model === "haiku" ? HAIKU : SONNET;

  const anthropicMessages: Anthropic.MessageParam[] = messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  let currentMessages = [...anthropicMessages];
  let iterations = 0;

  while (iterations < 8) {
    iterations++;

    const response = await client.messages.create({
      model,
      max_tokens: 4096,
      system: [{ type: "text", text: EXECUTOR_SYSTEM, cache_control: { type: "ephemeral" } }],
      tools: TOOLS,
      messages: currentMessages,
    });

    currentMessages.push({ role: "assistant", content: response.content as any });

    if (response.stop_reason === "end_turn") {
      const textBlock = response.content.find((b) => b.type === "text");
      return textBlock?.type === "text" ? textBlock.text : "";
    }

    if (response.stop_reason === "tool_use") {
      const toolUseBlocks = response.content.filter(
        (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
      );

      const toolResults = await Promise.all(
        toolUseBlocks.map(async (toolUse) => {
          onToolCall?.(toolUse.name, toolUse.input as Record<string, unknown>);
          try {
            const result = await executeTool(toolUse.name, toolUse.input as Record<string, any>, accessToken);
            return { type: "tool_result" as const, tool_use_id: toolUse.id, content: JSON.stringify(result, null, 2) };
          } catch (error) {
            return { type: "tool_result" as const, tool_use_id: toolUse.id, content: `Error: ${error instanceof Error ? error.message : "Unknown error"}`, is_error: true };
          }
        })
      );

      currentMessages.push({ role: "user", content: toolResults as any });
    }
  }

  return "I ran into an issue. Please try again.";
}

// Streaming chat — uses the full Plan → Execute → Synthesize pipeline.
export async function* chatStream(options: ChatOptions): AsyncGenerator<string> {
  const { messages, accessToken, onToolCall } = options;

  const anthropicMessages: Anthropic.MessageParam[] = messages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const lastUserMessage = messages[messages.length - 1]?.content || "";

  // ── Phase 1: Plan (Sonnet) ──────────────────────────────────────────────────
  const plan = await createPlan(lastUserMessage, anthropicMessages.slice(0, -1));

  // ── Phase 2a: No tools needed — Haiku responds directly ────────────────────
  if (!plan.requiresTools) {
    const stream = await client.messages.stream({
      model: HAIKU,
      max_tokens: 1024,
      system: [{ type: "text", text: EXECUTOR_SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: anthropicMessages,
    });
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        yield event.delta.text;
      }
    }
    return;
  }

  // ── Phase 2b: Haiku tool loop ───────────────────────────────────────────────
  const { messages: loopMessages, haikuFinalText } = await runHaikuToolLoop(
    anthropicMessages,
    plan,
    accessToken,
    onToolCall
  );

  // ── Phase 3a: Haiku synthesis (most queries) ────────────────────────────────
  if (plan.useHaikuSynthesis) {
    // If Haiku already produced a final text in the tool loop, stream it char by char
    if (haikuFinalText) {
      // Simulate streaming for consistent UX
      const chunkSize = 8;
      for (let i = 0; i < haikuFinalText.length; i += chunkSize) {
        yield haikuFinalText.slice(i, i + chunkSize);
        // Tiny yield to keep the event loop responsive without a real sleep
        await new Promise((r) => setImmediate(r));
      }
      return;
    }

    // Haiku didn't produce a final text (ended in tool_use) — ask it to synthesize
    const stream = await client.messages.stream({
      model: HAIKU,
      max_tokens: 2048,
      system: [
        { type: "text", text: EXECUTOR_SYSTEM, cache_control: { type: "ephemeral" } },
        { type: "text", text: `\n\n**TASK:** ${plan.instruction}` },
      ],
      messages: loopMessages,
    });
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        yield event.delta.text;
      }
    }
    return;
  }

  // ── Phase 3b: Sonnet synthesis (drafts, complex reasoning) ──────────────────
  yield* sonnetSynthesisStream(loopMessages, plan.instruction);
}

// ── Daily Briefing ────────────────────────────────────────────────────────────
// Always Sonnet — quality matters for the flagship daily summary.

export async function generateDailyBriefing(accessToken: string): Promise<string> {
  const prompt = `Generate my morning briefing for ${format(new Date(), "EEEE, MMMM d, yyyy")}.

Steps:
1. get_today_events — full day schedule
2. get_emails with query "is:unread newer_than:1d" — overnight emails
3. get_slack_activity with hours_back: 16 — family messages since yesterday evening

Format:
## Good morning! Here's your ${format(new Date(), "EEEE")} briefing.

**📅 Today's Schedule** — [count] events
[Time · Title · Location/Meet link if present]

**📧 Email Highlights** — [count] unread
[Top 3–5 by importance. Flag anything urgent with ⚡]

**💬 Family Slack**
[Notable messages or "Quiet overnight" if nothing significant]

**⚡ Action Items**
[Bullets — what actually needs attention today]

Rules: be tight, skip noise, flag conflicts or buffer-time issues.`;

  return chat({
    messages: [{ role: "user", content: prompt }],
    accessToken,
    model: "sonnet",
  });
}

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { chatStream } from "@/lib/claude";
import { saveMessage, createConversation, getConversation, getMessages } from "@/lib/db";
import { generateId } from "@/lib/utils";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.error === "RefreshAccessTokenError") {
    return NextResponse.json({ error: "Session expired, please sign in again" }, { status: 401 });
  }

  const { message, conversationId: existingConvId } = await req.json();

  if (!message?.trim()) {
    return NextResponse.json({ error: "Message is required" }, { status: 400 });
  }

  // Ensure conversation exists
  const conversationId = existingConvId || generateId();
  const existing = getConversation(conversationId);
  if (!existing) {
    createConversation(conversationId, message.slice(0, 60));
  }

  // Save user message
  const userMsgId = generateId();
  saveMessage({
    id: userMsgId,
    conversationId,
    role: "user",
    content: message,
  });

  // Load conversation history (last 20 messages for context)
  const history = getMessages(conversationId, 20) as Array<{
    role: "user" | "assistant";
    content: string;
  }>;

  // Build message list for Claude (exclude the just-saved user message — it's already in history)
  const messagesForClaude = history.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  // Stream response
  const encoder = new TextEncoder();
  const assistantMsgId = generateId();
  let fullResponse = "";

  const stream = new ReadableStream({
    async start(controller) {
      try {
        // Send conversationId first so the client can track it
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ type: "meta", conversationId })}\n\n`
          )
        );

        for await (const chunk of chatStream({
          messages: messagesForClaude,
          accessToken: session.accessToken!,
          onToolCall: (name, input) => {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: "tool", name, input })}\n\n`
              )
            );
          },
        })) {
          fullResponse += chunk;
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: "text", text: chunk })}\n\n`)
          );
        }

        // Save the complete assistant response
        saveMessage({
          id: assistantMsgId,
          conversationId,
          role: "assistant",
          content: fullResponse,
        });

        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done" })}\n\n`));
        controller.close();
      } catch (error) {
        const msg = error instanceof Error ? error.message : "An error occurred";
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: "error", message: msg })}\n\n`)
        );
        controller.close();
      }
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

// Get conversation history
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const conversationId = searchParams.get("conversationId");

  if (!conversationId) {
    return NextResponse.json({ error: "conversationId required" }, { status: 400 });
  }

  const messages = getMessages(conversationId, 100);
  return NextResponse.json({ messages });
}

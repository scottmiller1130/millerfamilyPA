import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  listChannels,
  getChannelMessages,
  sendMessage,
  getRecentActivity,
} from "@/lib/slack";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action") || "channels";

  try {
    switch (action) {
      case "channels": {
        const channels = await listChannels();
        return NextResponse.json({ channels });
      }

      case "messages": {
        const channelId = searchParams.get("channelId");
        if (!channelId) {
          return NextResponse.json({ error: "channelId required" }, { status: 400 });
        }
        const limit = parseInt(searchParams.get("limit") || "20");
        const messages = await getChannelMessages(channelId, { limit });
        return NextResponse.json({ messages });
      }

      case "activity": {
        const hoursBack = parseInt(searchParams.get("hoursBack") || "24");
        const activity = await getRecentActivity(hoursBack);
        return NextResponse.json({ activity });
      }

      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (error) {
    console.error("Slack GET error:", error);
    return NextResponse.json({ error: "Failed to fetch Slack data" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { channelId, text, threadTs } = await req.json();

  if (!channelId || !text) {
    return NextResponse.json({ error: "channelId and text required" }, { status: 400 });
  }

  try {
    const result = await sendMessage(channelId, text, { threadTs });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Slack post error:", error);
    return NextResponse.json({ error: "Failed to send message" }, { status: 500 });
  }
}

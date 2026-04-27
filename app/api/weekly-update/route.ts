import { NextRequest, NextResponse } from "next/server";
import { generateWeeklySlackUpdate } from "@/lib/claude";
import { sendMessage } from "@/lib/slack";

export async function GET(req: NextRequest) {
  const secret = req.nextUrl.searchParams.get("secret");
  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const channelId = process.env.WEEKLY_UPDATE_CHANNEL_ID;
  if (!channelId) {
    return NextResponse.json(
      { error: "WEEKLY_UPDATE_CHANNEL_ID not configured" },
      { status: 500 }
    );
  }

  try {
    const update = await generateWeeklySlackUpdate();
    await sendMessage(channelId, update);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Weekly update error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to generate update" },
      { status: 500 }
    );
  }
}

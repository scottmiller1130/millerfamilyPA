import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { generateDailyBriefing } from "@/lib/claude";
import { saveBriefing, getBriefing } from "@/lib/db";
import { format } from "date-fns";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const today = format(new Date(), "yyyy-MM-dd");
  const { searchParams } = new URL(req.url);
  const force = searchParams.get("force") === "true";

  // Return cached briefing if available (saves API costs)
  if (!force) {
    const cached = getBriefing(today);
    if (cached) {
      return NextResponse.json({ briefing: cached, cached: true, date: today });
    }
  }

  try {
    const briefing = await generateDailyBriefing(session.accessToken);
    saveBriefing(today, briefing);
    return NextResponse.json({ briefing, cached: false, date: today });
  } catch (error) {
    console.error("Briefing generation error:", error);
    return NextResponse.json({ error: "Failed to generate briefing" }, { status: 500 });
  }
}

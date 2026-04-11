import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { listEmails, getEmail, sendEmail, searchEmails, getUnreadCount } from "@/lib/gmail";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action") || "list";

  try {
    switch (action) {
      case "list": {
        const query = searchParams.get("query") || "";
        const maxResults = parseInt(searchParams.get("maxResults") || "20");
        const label = searchParams.get("label") || "INBOX";
        const emails = await listEmails(session.accessToken, {
          query,
          maxResults,
          labelIds: [label],
        });
        return NextResponse.json({ emails });
      }

      case "get": {
        const emailId = searchParams.get("id");
        if (!emailId) return NextResponse.json({ error: "id required" }, { status: 400 });
        const email = await getEmail(session.accessToken, emailId);
        return NextResponse.json({ email });
      }

      case "search": {
        const query = searchParams.get("query");
        if (!query) return NextResponse.json({ error: "query required" }, { status: 400 });
        const emails = await searchEmails(session.accessToken, query);
        return NextResponse.json({ emails });
      }

      case "unread_count": {
        const count = await getUnreadCount(session.accessToken);
        return NextResponse.json({ count });
      }

      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (error) {
    console.error("Email API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch emails" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();

  try {
    const result = await sendEmail(session.accessToken, {
      to: body.to,
      subject: body.subject,
      body: body.body,
      cc: body.cc,
      replyToMessageId: body.replyToMessageId,
      threadId: body.threadId,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Send email error:", error);
    return NextResponse.json({ error: "Failed to send email" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  listCalendarEvents,
  getTodayEvents,
  getWeekEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  listCalendars,
} from "@/lib/google-calendar";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action") || "week";

  try {
    switch (action) {
      case "today": {
        const events = await getTodayEvents(session.accessToken);
        return NextResponse.json({ events });
      }

      case "week": {
        const events = await getWeekEvents(session.accessToken);
        return NextResponse.json({ events });
      }

      case "range": {
        const timeMin = searchParams.get("timeMin");
        const timeMax = searchParams.get("timeMax");
        const calendarId = searchParams.get("calendarId") || "primary";
        const events = await listCalendarEvents(session.accessToken, {
          calendarId,
          timeMin: timeMin || undefined,
          timeMax: timeMax || undefined,
        });
        return NextResponse.json({ events });
      }

      case "calendars": {
        const calendars = await listCalendars(session.accessToken);
        return NextResponse.json({ calendars });
      }

      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (error) {
    console.error("Calendar GET error:", error);
    return NextResponse.json({ error: "Failed to fetch calendar data" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();

  try {
    const event = await createEvent(session.accessToken, body);
    return NextResponse.json({ event });
  } catch (error) {
    console.error("Calendar create error:", error);
    return NextResponse.json({ error: "Failed to create event" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { eventId, calendarId, ...updates } = body;

  if (!eventId) {
    return NextResponse.json({ error: "eventId required" }, { status: 400 });
  }

  try {
    const event = await updateEvent(session.accessToken, eventId, updates, calendarId);
    return NextResponse.json({ event });
  } catch (error) {
    console.error("Calendar update error:", error);
    return NextResponse.json({ error: "Failed to update event" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const eventId = searchParams.get("eventId");
  const calendarId = searchParams.get("calendarId") || "primary";

  if (!eventId) {
    return NextResponse.json({ error: "eventId required" }, { status: 400 });
  }

  try {
    await deleteEvent(session.accessToken, eventId, calendarId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Calendar delete error:", error);
    return NextResponse.json({ error: "Failed to delete event" }, { status: 500 });
  }
}

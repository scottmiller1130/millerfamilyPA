import { google } from "googleapis";
import type { CalendarEvent } from "@/types";

function getCalendarClient(accessToken: string) {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });
  return google.calendar({ version: "v3", auth });
}

function mapEvent(event: any, calendarId: string, calendarName?: string): CalendarEvent {
  const start = event.start?.dateTime || event.start?.date || "";
  const end = event.end?.dateTime || event.end?.date || "";
  const allDay = !event.start?.dateTime;

  const meetLink =
    event.hangoutLink ||
    event.conferenceData?.entryPoints?.find((e: any) => e.entryPointType === "video")?.uri;

  return {
    id: event.id,
    title: event.summary || "(No Title)",
    description: event.description,
    location: event.location,
    start,
    end,
    allDay,
    attendees: (event.attendees || []).map((a: any) => ({
      email: a.email,
      name: a.displayName,
      responseStatus: a.responseStatus,
    })),
    organizer: event.organizer?.email,
    calendarId,
    calendarName,
    status: event.status || "confirmed",
    meetLink,
  };
}

export async function listCalendarEvents(
  accessToken: string,
  options: {
    calendarId?: string;
    timeMin?: string;
    timeMax?: string;
    maxResults?: number;
    singleEvents?: boolean;
  } = {}
): Promise<CalendarEvent[]> {
  const calendar = getCalendarClient(accessToken);
  const {
    calendarId = "primary",
    timeMin = new Date().toISOString(),
    timeMax,
    maxResults = 20,
    singleEvents = true,
  } = options;

  const defaultTimeMax =
    timeMax ||
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const res = await calendar.events.list({
    calendarId,
    timeMin,
    timeMax: defaultTimeMax,
    maxResults,
    singleEvents,
    orderBy: "startTime",
  });

  return (res.data.items || []).map((e) => mapEvent(e, calendarId));
}

export async function getTodayEvents(accessToken: string): Promise<CalendarEvent[]> {
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);

  return listCalendarEvents(accessToken, {
    timeMin: startOfDay.toISOString(),
    timeMax: endOfDay.toISOString(),
    maxResults: 50,
  });
}

export async function getWeekEvents(accessToken: string): Promise<CalendarEvent[]> {
  const now = new Date();
  const endOfWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  return listCalendarEvents(accessToken, {
    timeMin: now.toISOString(),
    timeMax: endOfWeek.toISOString(),
    maxResults: 50,
  });
}

export async function createEvent(
  accessToken: string,
  options: {
    title: string;
    start: string;
    end: string;
    description?: string;
    location?: string;
    attendees?: string[];
    calendarId?: string;
    addGoogleMeet?: boolean;
  }
): Promise<CalendarEvent> {
  const calendar = getCalendarClient(accessToken);
  const calendarId = options.calendarId || "primary";

  const event: any = {
    summary: options.title,
    description: options.description,
    location: options.location,
    start: { dateTime: options.start },
    end: { dateTime: options.end },
    attendees: options.attendees?.map((email) => ({ email })),
  };

  if (options.addGoogleMeet) {
    event.conferenceData = {
      createRequest: {
        requestId: `meet-${Date.now()}`,
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    };
  }

  const res = await calendar.events.insert({
    calendarId,
    requestBody: event,
    conferenceDataVersion: options.addGoogleMeet ? 1 : undefined,
    sendUpdates: options.attendees?.length ? "all" : "none",
  });

  return mapEvent(res.data, calendarId);
}

export async function updateEvent(
  accessToken: string,
  eventId: string,
  updates: Partial<{
    title: string;
    start: string;
    end: string;
    description: string;
    location: string;
    attendees: string[];
  }>,
  calendarId = "primary"
): Promise<CalendarEvent> {
  const calendar = getCalendarClient(accessToken);

  // Fetch existing event first
  const existing = await calendar.events.get({ calendarId, eventId });
  const event = existing.data;

  if (updates.title) event.summary = updates.title;
  if (updates.description !== undefined) event.description = updates.description;
  if (updates.location !== undefined) event.location = updates.location;
  if (updates.start) event.start = { dateTime: updates.start };
  if (updates.end) event.end = { dateTime: updates.end };
  if (updates.attendees) event.attendees = updates.attendees.map((email) => ({ email }));

  const res = await calendar.events.update({
    calendarId,
    eventId,
    requestBody: event,
    sendUpdates: "all",
  });

  return mapEvent(res.data, calendarId);
}

export async function deleteEvent(
  accessToken: string,
  eventId: string,
  calendarId = "primary"
): Promise<void> {
  const calendar = getCalendarClient(accessToken);
  await calendar.events.delete({
    calendarId,
    eventId,
    sendUpdates: "all",
  });
}

export async function listCalendars(
  accessToken: string
): Promise<Array<{ id: string; name: string; primary?: boolean; color?: string }>> {
  const calendar = getCalendarClient(accessToken);
  const res = await calendar.calendarList.list();

  return (res.data.items || []).map((c) => ({
    id: c.id!,
    name: c.summary || c.id!,
    primary: c.primary || false,
    color: c.backgroundColor ?? undefined,
  }));
}

export async function findAvailableSlots(
  accessToken: string,
  duration: number, // minutes
  lookAheadDays = 3
): Promise<Array<{ start: string; end: string }>> {
  const events = await listCalendarEvents(accessToken, {
    timeMin: new Date().toISOString(),
    timeMax: new Date(Date.now() + lookAheadDays * 24 * 60 * 60 * 1000).toISOString(),
    maxResults: 100,
  });

  const slots: Array<{ start: string; end: string }> = [];
  const workStart = 9; // 9 AM
  const workEnd = 18;  // 6 PM

  const now = new Date();
  for (let dayOffset = 0; dayOffset < lookAheadDays; dayOffset++) {
    const day = new Date(now);
    day.setDate(day.getDate() + dayOffset);

    if (day.getDay() === 0 || day.getDay() === 6) continue; // Skip weekends

    const dayEvents = events.filter((e) => {
      const eventDate = new Date(e.start);
      return (
        eventDate.getDate() === day.getDate() &&
        eventDate.getMonth() === day.getMonth()
      );
    });

    // Simple slot finding: look for gaps between events
    let cursor = new Date(day);
    cursor.setHours(workStart, 0, 0, 0);
    const dayEnd = new Date(day);
    dayEnd.setHours(workEnd, 0, 0, 0);

    for (const event of dayEvents.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())) {
      const eventStart = new Date(event.start);
      const gapMinutes = (eventStart.getTime() - cursor.getTime()) / 60000;
      if (gapMinutes >= duration) {
        slots.push({
          start: cursor.toISOString(),
          end: new Date(cursor.getTime() + duration * 60000).toISOString(),
        });
      }
      cursor = new Date(event.end);
    }

    const remainingMinutes = (dayEnd.getTime() - cursor.getTime()) / 60000;
    if (remainingMinutes >= duration) {
      slots.push({
        start: cursor.toISOString(),
        end: new Date(cursor.getTime() + duration * 60000).toISOString(),
      });
    }

    if (slots.length >= 5) break;
  }

  return slots.slice(0, 5);
}

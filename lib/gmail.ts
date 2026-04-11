import { google } from "googleapis";
import type { Email } from "@/types";

function getGmailClient(accessToken: string) {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });
  return google.gmail({ version: "v1", auth });
}

function decodeBase64(data: string): string {
  return Buffer.from(data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf-8");
}

function extractBody(payload: any): string {
  if (!payload) return "";

  if (payload.body?.data) {
    return decodeBase64(payload.body.data);
  }

  if (payload.parts) {
    // Prefer HTML, fall back to plain text
    const html = payload.parts.find((p: any) => p.mimeType === "text/html");
    const plain = payload.parts.find((p: any) => p.mimeType === "text/plain");
    const chosen = html || plain;
    if (chosen?.body?.data) return decodeBase64(chosen.body.data);

    // Recurse for nested parts
    for (const part of payload.parts) {
      const body = extractBody(part);
      if (body) return body;
    }
  }

  return "";
}

function getHeader(headers: any[], name: string): string {
  return headers?.find((h: any) => h.name.toLowerCase() === name.toLowerCase())?.value || "";
}

function parseEmailAddress(raw: string): { name: string; email: string } {
  const match = raw.match(/^(.*?)\s*<(.+?)>$/);
  if (match) return { name: match[1].trim().replace(/"/g, ""), email: match[2].trim() };
  return { name: raw, email: raw };
}

export async function listEmails(
  accessToken: string,
  options: { query?: string; maxResults?: number; labelIds?: string[] } = {}
): Promise<Email[]> {
  const gmail = getGmailClient(accessToken);
  const { query = "", maxResults = 20, labelIds = ["INBOX"] } = options;

  const listRes = await gmail.users.messages.list({
    userId: "me",
    q: query,
    maxResults,
    labelIds,
  });

  const messages = listRes.data.messages || [];
  if (messages.length === 0) return [];

  const emailPromises = messages.map((msg) =>
    gmail.users.messages.get({
      userId: "me",
      id: msg.id!,
      format: "metadata",
      metadataHeaders: ["From", "To", "Subject", "Date"],
    })
  );

  const emailResponses = await Promise.all(emailPromises);

  return emailResponses.map((res) => {
    const msg = res.data;
    const headers = msg.payload?.headers || [];
    const fromRaw = getHeader(headers, "From");
    const { name: fromName, email: fromEmail } = parseEmailAddress(fromRaw);
    const labels = msg.labelIds || [];

    return {
      id: msg.id!,
      threadId: msg.threadId!,
      subject: getHeader(headers, "Subject") || "(no subject)",
      from: fromEmail,
      fromName,
      to: getHeader(headers, "To"),
      date: getHeader(headers, "Date"),
      snippet: msg.snippet || "",
      isRead: !labels.includes("UNREAD"),
      isStarred: labels.includes("STARRED"),
      labels,
      hasAttachments: (msg.payload?.parts || []).some(
        (p: any) => p.filename && p.filename.length > 0
      ),
    };
  });
}

export async function getEmail(accessToken: string, emailId: string): Promise<Email> {
  const gmail = getGmailClient(accessToken);

  const res = await gmail.users.messages.get({
    userId: "me",
    id: emailId,
    format: "full",
  });

  const msg = res.data;
  const headers = msg.payload?.headers || [];
  const fromRaw = getHeader(headers, "From");
  const { name: fromName, email: fromEmail } = parseEmailAddress(fromRaw);
  const labels = msg.labelIds || [];
  const body = extractBody(msg.payload);

  // Mark as read
  if (labels.includes("UNREAD")) {
    await gmail.users.messages.modify({
      userId: "me",
      id: emailId,
      requestBody: { removeLabelIds: ["UNREAD"] },
    });
  }

  return {
    id: msg.id!,
    threadId: msg.threadId!,
    subject: getHeader(headers, "Subject") || "(no subject)",
    from: fromEmail,
    fromName,
    to: getHeader(headers, "To"),
    date: getHeader(headers, "Date"),
    snippet: msg.snippet || "",
    body,
    isRead: true,
    isStarred: labels.includes("STARRED"),
    labels,
    hasAttachments: (msg.payload?.parts || []).some(
      (p: any) => p.filename && p.filename.length > 0
    ),
  };
}

export async function sendEmail(
  accessToken: string,
  options: { to: string; subject: string; body: string; cc?: string; replyToMessageId?: string; threadId?: string }
): Promise<{ id: string; threadId: string }> {
  const gmail = getGmailClient(accessToken);

  // Get user's email for From header
  const profile = await gmail.users.getProfile({ userId: "me" });
  const fromEmail = profile.data.emailAddress;

  const headers = [
    `From: ${fromEmail}`,
    `To: ${options.to}`,
    options.cc ? `Cc: ${options.cc}` : null,
    `Subject: ${options.subject}`,
    "Content-Type: text/plain; charset=UTF-8",
    options.replyToMessageId ? `In-Reply-To: ${options.replyToMessageId}` : null,
    options.replyToMessageId ? `References: ${options.replyToMessageId}` : null,
  ]
    .filter(Boolean)
    .join("\r\n");

  const raw = Buffer.from(`${headers}\r\n\r\n${options.body}`)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const res = await gmail.users.messages.send({
    userId: "me",
    requestBody: {
      raw,
      threadId: options.threadId,
    },
  });

  return { id: res.data.id!, threadId: res.data.threadId! };
}

export async function searchEmails(
  accessToken: string,
  query: string,
  maxResults = 10
): Promise<Email[]> {
  return listEmails(accessToken, { query, maxResults });
}

export async function getUnreadCount(accessToken: string): Promise<number> {
  const gmail = getGmailClient(accessToken);
  const res = await gmail.users.messages.list({
    userId: "me",
    labelIds: ["INBOX", "UNREAD"],
    maxResults: 1,
  });
  return res.data.resultSizeEstimate || 0;
}

export async function starEmail(accessToken: string, emailId: string): Promise<void> {
  const gmail = getGmailClient(accessToken);
  await gmail.users.messages.modify({
    userId: "me",
    id: emailId,
    requestBody: { addLabelIds: ["STARRED"] },
  });
}

export async function archiveEmail(accessToken: string, emailId: string): Promise<void> {
  const gmail = getGmailClient(accessToken);
  await gmail.users.messages.modify({
    userId: "me",
    id: emailId,
    requestBody: { removeLabelIds: ["INBOX"] },
  });
}

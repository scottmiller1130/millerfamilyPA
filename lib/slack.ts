import { WebClient } from "@slack/web-api";
import type { SlackMessage, SlackChannel } from "@/types";

function getSlackClient(): WebClient {
  if (!process.env.SLACK_BOT_TOKEN) {
    throw new Error("SLACK_BOT_TOKEN is not configured");
  }
  return new WebClient(process.env.SLACK_BOT_TOKEN);
}

// Cache user names to avoid repeated API calls
const userCache = new Map<string, string>();

async function getUserName(client: WebClient, userId: string): Promise<string> {
  if (userCache.has(userId)) return userCache.get(userId)!;

  try {
    const res = await client.users.info({ user: userId });
    const name =
      (res.user as any)?.profile?.display_name ||
      (res.user as any)?.real_name ||
      (res.user as any)?.name ||
      userId;
    userCache.set(userId, name);
    return name;
  } catch {
    return userId;
  }
}

async function formatMessage(client: WebClient, msg: any): Promise<SlackMessage> {
  const userName = msg.user ? await getUserName(client, msg.user) : "Unknown";

  return {
    ts: msg.ts,
    userId: msg.user || "",
    userName,
    channel: msg.channel || "",
    text: msg.text || "",
    reactions: msg.reactions?.map((r: any) => ({
      name: r.name,
      count: r.count,
    })),
    threadTs: msg.thread_ts,
    replyCount: msg.reply_count,
  };
}

export async function listChannels(): Promise<SlackChannel[]> {
  const client = getSlackClient();

  const res = await client.conversations.list({
    types: "public_channel,private_channel",
    limit: 100,
  });

  return (res.channels || []).map((ch: any) => ({
    id: ch.id,
    name: ch.name,
    isPrivate: ch.is_private,
    topic: ch.topic?.value,
    memberCount: ch.num_members,
  }));
}

export async function getChannelMessages(
  channelId: string,
  options: { limit?: number; oldest?: string } = {}
): Promise<SlackMessage[]> {
  const client = getSlackClient();
  const { limit = 20, oldest } = options;

  const res = await client.conversations.history({
    channel: channelId,
    limit,
    oldest,
  });

  const messages = (res.messages || []).filter((m: any) => m.type === "message" && !m.subtype);

  return Promise.all(messages.map((m: any) => formatMessage(client, { ...m, channel: channelId })));
}

export async function getChannelName(channelId: string): Promise<string> {
  try {
    const client = getSlackClient();
    const res = await client.conversations.info({ channel: channelId });
    return (res.channel as any)?.name || channelId;
  } catch {
    return channelId;
  }
}

export async function sendMessage(
  channelId: string,
  text: string,
  options: { threadTs?: string; blocks?: any[] } = {}
): Promise<{ ts: string; channelId: string }> {
  const client = getSlackClient();

  const res = await client.chat.postMessage({
    channel: channelId,
    text,
    thread_ts: options.threadTs,
    blocks: options.blocks,
  });

  return {
    ts: res.ts!,
    channelId: res.channel!,
  };
}

export async function getRecentActivity(
  hoursBack = 24
): Promise<Array<{ channel: SlackChannel; messages: SlackMessage[] }>> {
  const client = getSlackClient();
  const channels = await listChannels();
  const oldest = String(Math.floor(Date.now() / 1000) - hoursBack * 3600);

  const results: Array<{ channel: SlackChannel; messages: SlackMessage[] }> = [];

  for (const channel of channels.slice(0, 10)) {
    try {
      const res = await client.conversations.history({
        channel: channel.id,
        limit: 10,
        oldest,
      });

      const messages = (res.messages || []).filter(
        (m: any) => m.type === "message" && !m.subtype
      );

      if (messages.length > 0) {
        const formatted = await Promise.all(
          messages.map((m: any) =>
            formatMessage(client, { ...m, channel: channel.id, channelName: channel.name })
          )
        );
        results.push({
          channel: { ...channel, unreadCount: messages.length },
          messages: formatted,
        });
      }
    } catch {
      // Skip channels we can't read
    }
  }

  return results;
}

export async function getDMs(): Promise<SlackChannel[]> {
  const client = getSlackClient();

  const res = await client.conversations.list({
    types: "im",
    limit: 20,
  });

  return Promise.all(
    ((res.channels || []) as any[]).map(async (ch) => ({
      id: ch.id,
      name: await getUserName(client, ch.user),
      isPrivate: true,
    }))
  );
}

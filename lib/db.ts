// Lightweight SQLite wrapper — zero server process, ideal for Mac Mini
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(process.cwd(), "data", "pa.db");

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;

  // Ensure directory exists
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");  // Better concurrent read performance
  db.pragma("synchronous = NORMAL");
  initSchema(db);
  return db;
}

function initSchema(db: Database.Database): void {
  db.exec(`
    -- Chat conversation history
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      title TEXT,
      message_count INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      tool_calls TEXT,  -- JSON
      FOREIGN KEY (conversation_id) REFERENCES conversations(id)
    );

    CREATE INDEX IF NOT EXISTS idx_messages_conversation
      ON messages(conversation_id, created_at);

    -- Daily briefings cache
    CREATE TABLE IF NOT EXISTS briefings (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL UNIQUE,  -- YYYY-MM-DD
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Simple key-value store for app settings
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Action items / follow-ups tracked by the PA
    CREATE TABLE IF NOT EXISTS action_items (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      detail TEXT,
      source TEXT,  -- 'email', 'calendar', 'slack', 'manual'
      source_id TEXT,
      due_date TEXT,
      completed INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      completed_at TEXT
    );
  `);
}

// ── Conversations ─────────────────────────────────────────────────────────────

export function createConversation(id: string, title?: string): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO conversations (id, title) VALUES (?, ?)
  `).run(id, title || null);
}

export function getConversation(id: string) {
  return getDb().prepare("SELECT * FROM conversations WHERE id = ?").get(id);
}

export function listConversations(limit = 20) {
  return getDb()
    .prepare("SELECT * FROM conversations ORDER BY updated_at DESC LIMIT ?")
    .all(limit);
}

export function saveMessage(opts: {
  id: string;
  conversationId: string;
  role: "user" | "assistant";
  content: string;
  toolCalls?: unknown;
}): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO messages (id, conversation_id, role, content, tool_calls)
    VALUES (?, ?, ?, ?, ?)
  `).run(
    opts.id,
    opts.conversationId,
    opts.role,
    opts.content,
    opts.toolCalls ? JSON.stringify(opts.toolCalls) : null
  );

  db.prepare(`
    UPDATE conversations
    SET updated_at = datetime('now'), message_count = message_count + 1
    WHERE id = ?
  `).run(opts.conversationId);
}

export function getMessages(conversationId: string, limit = 50) {
  return getDb()
    .prepare(
      "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC LIMIT ?"
    )
    .all(conversationId, limit);
}

// ── Briefings ─────────────────────────────────────────────────────────────────

export function saveBriefing(date: string, content: string): void {
  getDb()
    .prepare(`
      INSERT INTO briefings (id, date, content)
      VALUES (?, ?, ?)
      ON CONFLICT(date) DO UPDATE SET content = excluded.content, created_at = datetime('now')
    `)
    .run(`briefing-${date}`, date, content);
}

export function getBriefing(date: string): string | null {
  const row = getDb()
    .prepare("SELECT content FROM briefings WHERE date = ?")
    .get(date) as any;
  return row?.content || null;
}

// ── Settings ──────────────────────────────────────────────────────────────────

export function getSetting(key: string): string | null {
  const row = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(key) as any;
  return row?.value || null;
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `)
    .run(key, value);
}

// ── Action Items ──────────────────────────────────────────────────────────────

export function saveActionItem(item: {
  id: string;
  title: string;
  detail?: string;
  source?: string;
  sourceId?: string;
  dueDate?: string;
}): void {
  getDb()
    .prepare(`
      INSERT OR REPLACE INTO action_items (id, title, detail, source, source_id, due_date)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(item.id, item.title, item.detail || null, item.source || null, item.sourceId || null, item.dueDate || null);
}

export function getActionItems(includeCompleted = false) {
  const query = includeCompleted
    ? "SELECT * FROM action_items ORDER BY created_at DESC"
    : "SELECT * FROM action_items WHERE completed = 0 ORDER BY created_at DESC";
  return getDb().prepare(query).all();
}

export function completeActionItem(id: string): void {
  getDb()
    .prepare(
      "UPDATE action_items SET completed = 1, completed_at = datetime('now') WHERE id = ?"
    )
    .run(id);
}

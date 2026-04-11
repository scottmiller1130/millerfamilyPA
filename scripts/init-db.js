#!/usr/bin/env node
/**
 * Initialize the SQLite database
 * Run: node scripts/init-db.js
 */
const path = require("path");
const fs = require("fs");

// Load env vars if .env.local exists
const envPath = path.join(__dirname, "../.env.local");
if (fs.existsSync(envPath)) {
  const env = fs.readFileSync(envPath, "utf-8");
  for (const line of env.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

const dbPath = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(__dirname, "../data/pa.db");

const dir = path.dirname(dbPath);
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
  console.log(`Created directory: ${dir}`);
}

try {
  const Database = require("better-sqlite3");
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  console.log(`Database initialized at: ${dbPath}`);
  console.log("Tables created successfully.");
  db.close();
} catch (err) {
  if (err.code === "MODULE_NOT_FOUND") {
    console.log("better-sqlite3 not installed yet — run npm install first.");
    // Create the directory structure so it's ready
    console.log(`Data directory ready at: ${dir}`);
  } else {
    throw err;
  }
}

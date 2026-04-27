#!/usr/bin/env node
/**
 * Sends the weekly Slack family update by calling the /api/weekly-update endpoint.
 *
 * Recommended crontab entry (Sundays at 6 PM):
 *   0 18 * * 0 cd /path/to/millerfamilyPA && node scripts/send-weekly-update.mjs >> logs/weekly-update.log 2>&1
 *
 * Or managed via PM2 — see ecosystem.config.js.
 */

import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadEnv() {
  try {
    const envFile = readFileSync(join(__dirname, "../.env.local"), "utf8");
    for (const line of envFile.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (key && !(key in process.env)) process.env[key] = val;
    }
  } catch {
    // .env.local may not exist in production if env vars are set externally
  }
}

loadEnv();

const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
const secret = process.env.CRON_SECRET;

if (!secret) {
  console.error("[weekly-update] CRON_SECRET is not set — aborting");
  process.exit(1);
}

const url = `${baseUrl}/api/weekly-update?secret=${encodeURIComponent(secret)}`;

console.log(`[weekly-update] ${new Date().toISOString()} — triggering update`);

try {
  const res = await fetch(url);
  const body = await res.json();

  if (!res.ok) {
    console.error("[weekly-update] Failed:", body);
    process.exit(1);
  }

  console.log("[weekly-update] Sent successfully");
} catch (err) {
  console.error("[weekly-update] Network error:", err.message);
  process.exit(1);
}

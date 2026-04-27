/**
 * PM2 process configuration for Miller Family PA
 * Mac Mini deployment
 *
 * Usage:
 *   pm2 start ecosystem.config.js
 *   pm2 save          — persist across reboots
 *   pm2 startup       — generate macOS startup command
 */
module.exports = {
  apps: [
    {
      name: "miller-pa",
      script: "node_modules/.bin/next",
      args: "start -p 3000",
      cwd: __dirname,
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "512M", // Restart if it somehow leaks past 512MB
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
      error_file: "./logs/pm2-error.log",
      out_file: "./logs/pm2-out.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss",
      merge_logs: true,
    },
    {
      // Sends the weekly Slack family update every Sunday at 6 PM.
      // Requires CRON_SECRET and WEEKLY_UPDATE_CHANNEL_ID in .env.local
      name: "miller-pa-weekly",
      script: "scripts/send-weekly-update.mjs",
      cwd: __dirname,
      cron_restart: "0 18 * * 0",
      autorestart: false,
      watch: false,
      env: {
        NODE_ENV: "production",
      },
      error_file: "./logs/weekly-update-error.log",
      out_file: "./logs/weekly-update.log",
      log_date_format: "YYYY-MM-DD HH:mm:ss",
      merge_logs: true,
    },
  ],
};

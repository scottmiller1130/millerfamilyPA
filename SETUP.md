# Miller Family PA — Mac Mini Setup Guide

Run on a 5-year-old Mac Mini (2019–2021). Expected idle RAM: ~200MB, <1% CPU.

---

## Prerequisites

Install these once:

```bash
# Install Homebrew if you don't have it
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install Node.js 20 LTS
brew install node@20
echo 'export PATH="/opt/homebrew/opt/node@20/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc

# Install PM2 (process manager)
npm install -g pm2
```

---

## 1. Clone and Install

```bash
cd ~
git clone <your-repo-url> millerfamilyPA
cd millerfamilyPA
npm install
```

---

## 2. Google Cloud Setup (Gmail + Calendar)

1. Go to [console.cloud.google.com](https://console.cloud.google.com)
2. Create a new project → "Miller Family PA"
3. **Enable APIs**:
   - Gmail API
   - Google Calendar API
4. **OAuth consent screen**:
   - Type: External (or Internal if using Google Workspace)
   - Scopes: `gmail.readonly`, `gmail.send`, `gmail.modify`, `calendar`, `calendar.events`
5. **Credentials** → Create OAuth 2.0 Client ID:
   - Type: Web application
   - Authorized redirect URI: `http://localhost:3000/api/auth/callback/google`
   - (Also add your Cloudflare Tunnel URL if using remote access)

---

## 3. Slack App Setup

1. Go to [api.slack.com/apps](https://api.slack.com/apps) → Create App → From scratch
2. Name it "Miller PA", select your family workspace
3. **OAuth & Permissions** → Bot Token Scopes:
   ```
   channels:read
   channels:history
   groups:read
   groups:history
   im:read
   im:history
   chat:write
   users:read
   users:read.email
   ```
4. Install to workspace → copy the Bot User OAuth Token (`xoxb-...`)

---

## 4. Anthropic API Key

1. Go to [console.anthropic.com](https://console.anthropic.com)
2. Create an API key
3. **Cost note**: This app uses smart routing (Haiku for simple queries, Sonnet for complex) + prompt caching. Typical family usage: **$2–8/month**

---

## 5. Configure Environment

```bash
# Option A: Interactive setup
node scripts/setup.js

# Option B: Manual — copy and fill in
cp .env.example .env.local
nano .env.local
```

Required values:
```env
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=<generate with: openssl rand -base64 32>
GOOGLE_CLIENT_ID=<from Google Cloud Console>
GOOGLE_CLIENT_SECRET=<from Google Cloud Console>
ANTHROPIC_API_KEY=<from console.anthropic.com>
SLACK_BOT_TOKEN=xoxb-<your token>
```

---

## 6. Build and Run

```bash
# Build (takes 1-2 min on Mac Mini)
npm run build

# Start with PM2 (runs as background service)
pm2 start ecosystem.config.js

# Make it start on boot
pm2 save
pm2 startup
# Run the command it outputs
```

Access at: **http://localhost:3000**

---

## 7. Remote Access (Optional but Recommended)

Access your PA from anywhere using **Cloudflare Tunnel** (free):

```bash
# Install cloudflared
brew install cloudflare/cloudflare/cloudflared

# Authenticate (one-time)
cloudflared tunnel login

# Create tunnel
cloudflared tunnel create miller-pa

# Create config
mkdir -p ~/.cloudflared
cat > ~/.cloudflared/config.yml << EOF
tunnel: miller-pa
credentials-file: /Users/$(whoami)/.cloudflared/<tunnel-id>.json

ingress:
  - hostname: pa.yourdomain.com
    service: http://localhost:3000
  - service: http_status:404
EOF

# Route traffic
cloudflared tunnel route dns miller-pa pa.yourdomain.com

# Start tunnel (as PM2 service)
pm2 start "cloudflared tunnel run miller-pa" --name cloudflare-tunnel
pm2 save
```

Then update `NEXTAUTH_URL=https://pa.yourdomain.com` and add your tunnel URL to Google OAuth redirect URIs.

**Alternative: Tailscale** (easier for family-only access)
```bash
brew install tailscale
# Open Tailscale and log in — done.
# Access via the Mac Mini's Tailscale IP
```

---

## Useful PM2 Commands

```bash
pm2 status              # Check app status
pm2 logs miller-pa      # View logs
pm2 restart miller-pa   # Restart app
pm2 stop miller-pa      # Stop app
pm2 monit               # Live dashboard
```

---

## Updating

```bash
cd ~/millerfamilyPA
git pull
npm install
npm run build
pm2 restart miller-pa
```

---

## Resource Usage (Mac Mini)

| State | RAM | CPU |
|---|---|---|
| Idle | ~180–220 MB | <0.5% |
| Active chat | ~250–350 MB | 2–5% |
| Building | ~600 MB peak | 80–100% (briefly) |

The app is designed to be light. It will run comfortably alongside other Mac Mini services.

# Telegram Gebeya — Production Deployment & Ops Guide

Full production runbook for **Telegram Gebeya** (`bondasync-web` on Vercel + `bondasync-ingest` 24/7 worker on Render/Railway + MongoDB Atlas + Cloudflare R2 + Gemini Vision).

---

## 1. Pre-Launch Credential Rotation Checklist (`P26`)

Before launching publicly or onboarding merchants, rotate any credentials that were created during initial setup:

1. **Cloudflare R2 Scoped Token:**
   - Open Cloudflare Dashboard → **R2 Object Storage** → **Manage R2 API Tokens** → **Create Account API Token**.
   - Set **Permissions** to **`Object Read & Write`** (NOT Admin Read & Write).
   - Scope **Specify bucket(s)** strictly to **`bondasync-images`** only.
   - Update `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` in `bondasync-ingest/.env` and Render/Railway, then revoke the old token.
2. **Google Gemini API Key:**
   - Open https://aistudio.google.com/apikey → create a fresh API key dedicated to `telegram-gebeya-prod`.
   - Update `GEMINI_API_KEY` in `bondasync-ingest/.env` and Render/Railway, then delete the old key.
3. **MongoDB Atlas Database Password:**
   - Open MongoDB Atlas → **Database Access** → edit your `bondasync` user → **Edit Password** (generate a strong alphanumeric password).
   - Update `MONGODB_URI` in **Vercel**, **Render/Railway**, `bondasync-web/.env.local`, and `bondasync-ingest/.env`.
4. **Ops Admin Password:**
   - Generate a strong `ADMIN_PASSWORD` (16+ characters) and add it to **Vercel** Environment Variables (and locally in `bondasync-web/.env.local`) to unlock `/admin`.
5. **Confirm Secret Hygiene:**
   - Verify `.env` and `.env.local` are gitignored and never appear in `git status`.

---

## 2. Frontend Deployment (`bondasync-web`) on Vercel

1. Connect the GitHub repository (`4545bk/telegram_gebeya`) in Vercel with **Root Directory** = `bondasync-web`.
2. Configure these **Environment Variables** in Vercel Project Settings:
   - `MONGODB_URI` = `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/bondasync?retryWrites=true&w=majority`
   - `MONGODB_DB` = `bondasync`
   - `NEXT_PUBLIC_SITE_URL` = `https://telegram-gebeya.vercel.app` (or your custom domain)
   - `ADMIN_PASSWORD` = strong password for `/admin`
   - *(Optional, for real-time Bot Sync)* `TELEGRAM_BOT_TOKEN` = token from `@BotFather`
   - *(Optional, for real-time Bot Sync)* `TELEGRAM_WEBHOOK_SECRET` = random 32-char string
3. Every `git push origin main` automatically deploys:
   - `/` (All-category search, Fresh Drops Today, Featured Storefronts, `EN / አማ` toggle, Saved Watchlist)
   - `/s/[shop]` (Shareable TikTok/Telegram-bio storefront with trust recency badges)
   - `/s/[shop]/insights` (Unlisted merchant analytics pitch card + copyable DM)
   - `/p/[channel]/[messageId]` (SEO-indexed product pages with `og:image`, JSON-LD, WhatsApp/Telegram share, Similar Items)
   - `/admin` (Password-protected Ops Dashboard: approve claims, monitor health & `sync_jobs`, feature shops, add channels)
   - `/sitemap.xml` & `/robots.txt` (Auto-generated SEO sitemap)

---

## 3. 24/7 Auto-Sync Worker (`bondasync-ingest`) (`P25`)

### Option A — GitHub Actions (Recommended: \$0 / No Credit Card Required)
Public GitHub repositories get **unlimited free GitHub Actions minutes**. This repo includes `.github/workflows/ingest.yml`, which automatically runs:
- Incremental sync (`--concurrency=3`) every **30 minutes**
- Zero-AI `SOLD / ተሽጧል` re-poll + 90-day archive at **6 AM & 6 PM Addis Ababa time**
- Manual 1-click trigger (`sync`, `repoll-sold`, `backfill`, or `discover`) from the **Actions** tab

**Setup (2 minutes, no card needed):**
1. Open your GitHub repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
2. Add these 6 required secrets:
   - `MONGODB_URI`
   - `GEMINI_API_KEY`
   - `R2_ACCOUNT_ID`
   - `R2_ACCESS_KEY_ID`
   - `R2_SECRET_ACCESS_KEY`
   - `R2_PUBLIC_BASE_URL`
   *(Optional defaults already set: `MONGODB_DB=bondasync`, `R2_BUCKET=bondasync-images`, `GEMINI_MODEL=gemini-3.1-flash-lite`.)*
3. Go to **Actions** → **Telegram Gebeya Auto-Sync** → **Run workflow** to verify your first cloud run!

### Option B — Render (Paid Worker Blueprint, ~\$7/mo)
The repository also includes `bondasync-ingest/Dockerfile` and root `render.yaml` if you later migrate to a dedicated Render worker:
1. Go to https://dashboard.render.com → **New +** → **Blueprint** → select `4545bk/telegram_gebeya`.
2. Render reads `render.yaml` (`bondasync-ingest/Dockerfile`, command `bun run index.ts --cron`).
3. Enter the secret environment variables when prompted (`GEMINI_API_KEY`, `R2_*`, `MONGODB_URI`).

### Option C — Railway
1. Go to https://railway.app/new → **Deploy from GitHub repo**.
2. Set **Root Directory** to `bondasync-ingest` (auto-detects `Dockerfile`).
3. Add the environment variables from `bondasync-ingest/.env.example`.

---

## 4. Optional: Real-Time Telegram Bot Admin Sync (`P19`)

When a claimed seller adds your official Telegram Bot as an admin of their public channel, new posts and `SOLD` edits ingest in **< 2 seconds** with zero scraping:

```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://telegram-gebeya.vercel.app/api/webhooks/telegram",
    "secret_token": "<TELEGRAM_WEBHOOK_SECRET>",
    "allowed_updates": ["channel_post", "edited_channel_post"]
  }'
```

Verify status anytime at `GET https://telegram-gebeya.vercel.app/api/webhooks/telegram`.

---

## 5. Pre-Push Verification Commands

Run both test suites and typechecks before pushing major updates:

```powershell
# Ingest worker checks (10 tests)
cd bondasync-ingest
npm run typecheck
bun test

# Web marketplace checks (7 tests + production build)
cd ..\bondasync-web
npm run typecheck
bun test
npm run build
```

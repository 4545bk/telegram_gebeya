# BondaSync Deployment Guide (Vercel + Render/Railway + MongoDB Atlas + R2)

## Pre-Deploy Security Checklist
Before pushing to GitHub or deploying publicly:
1. Rotate any API keys or passwords previously shared in chat (Cloudflare R2 token scoped to `Object Read & Write` on `bondasync-images` only, Gemini API key, and MongoDB `bondasync` password).
2. Confirm `.env` and `.env.local` are **never** committed (both are already in `.gitignore`).

---

## 1. Deploy Frontend (`bondasync-web`) to Vercel (Free)
1. Push this repo to GitHub.
2. Go to https://vercel.com/new → import the repository.
3. Set **Root Directory** to `bondasync-web`.
4. Add these **Environment Variables**:
   - `MONGODB_URI` = your `mongodb+srv://bondasync:<password>@<your-cluster>.mongodb.net/bondasync?retryWrites=true&w=majority`
   - `MONGODB_DB` = `bondasync`
   - `NEXT_PUBLIC_SITE_URL` = your Vercel URL (e.g. `https://bondasync.vercel.app`)
5. Click **Deploy**.
   - Routes live immediately: `/` (Gebeya Search), `/s/[shop]` (TikTok-bio storefronts), `/legal`, and the `/api/*` endpoints.

---

## 2. Deploy Auto-Sync Worker (`bondasync-ingest`) to Render or Railway
### Option A — Render (using included `render.yaml`)
1. Go to https://dashboard.render.com → **New +** → **Blueprint** → select your GitHub repo.
2. Render automatically reads `render.yaml` (`bondasync-ingest/Dockerfile` running `bun run index.ts --cron`).
3. Fill in the secret env vars when prompted (`GEMINI_API_KEY`, `R2_*`, `MONGODB_URI`).
4. Deploy — the worker syncs new posts every 25 minutes and re-polls `SOLD / ተሽጧል` edits twice daily.

### Option B — Railway
1. Go to https://railway.app/new → **Deploy from GitHub repo**.
2. Set **Root Directory** to `bondasync-ingest` (Railway auto-detects `Dockerfile`).
3. Add the env vars from `bondasync-ingest/.env.example`.

---

## 3. Adding More Addis Bonda Channels Later
- Edit `bondasync-ingest/channels.ts` (or insert a document into MongoDB's `shops` collection with `{ slug, telegramHandle, isActive: true }`).
- Run a one-off sync locally anytime:
  ```powershell
  cd bondasync-ingest
  bun run index.ts
  ```
- Re-poll sold items only (zero Gemini tokens):
  ```powershell
  bun run index.ts --repoll-sold
  ```

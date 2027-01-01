# HuluTera \$0 Self-Hosted Scale Blueprint (Oracle Always-Free ARM / Hetzner VPS)

When HuluTera grows past 500+ Telegram channels or outgrows GitHub Actions free minutes, deploy this entire open-source stack on an **Oracle Cloud Always-Free ARM VM (4 OCPU · 24 GB RAM · \$0/month forever)** or a **\$5/month Hetzner VPS**.

## Included Open-Source Services (100% MIT / Apache — \$0 SaaS Fees)
1. **Meilisearch (`:7700`)** — Sub-15ms Rust search engine with Ethiopian synonyms (`ጫማ`, `kophee`, `ስልክ`, `መኪና`). Set `MEILISEARCH_URL` and `MEILISEARCH_API_KEY` in Vercel to activate automatically.
2. **Umami Analytics (`:3002`)** — Cookie-free `<2 KB` real-time analytics. Set `NEXT_PUBLIC_UMAMI_URL` and `NEXT_PUBLIC_UMAMI_WEBSITE_ID` in Vercel.
3. **Uptime Kuma (`:3001`)** — 24/7 uptime monitor pointed at `https://www.hulutera.com/api/health/deep` with instant Telegram alerts.
4. **Continuous `bondasync-ingest` Worker** — Runs every 10 minutes continuously without consuming GitHub Actions minutes.

## Quick Start
```bash
cd infra
export MEILISEARCH_API_KEY="replace_with_strong_random_key"
export UMAMI_DB_PASSWORD="replace_with_strong_db_pass"
export UMAMI_APP_SECRET="replace_with_strong_app_secret"
docker compose up -d
```

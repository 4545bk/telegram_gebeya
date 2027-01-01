import { gzipSync } from "node:zlib";
import { S3Client } from "bun";
import { initMongoStore } from "./db";

const BACKUP_COLLECTIONS = [
  "shops",
  "shop_reviews",
  "user_alerts",
  "boost_requests",
  "blocked_channels",
  "admin_logs",
  "push_subscriptions",
] as const;

/**
 * Daily Automated MongoDB -> Cloudflare R2 Encrypted-at-Rest Backup ($0 cost).
 * Exports critical operational & user collections as gzipped JSON under
 * `backups/hulutera-YYYY-MM-DD.json.gz` so Atlas M0 free tier always has daily snapshots.
 */
async function main() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET?.trim() || "bondasync-images";

  if (!accountId || !accessKeyId || !secretAccessKey) {
    console.log("[backup] R2 credentials not set; skipping R2 backup.");
    return;
  }

  const mongo = await initMongoStore();
  if (!mongo) {
    console.log("[backup] MONGODB_URI not set; skipping backup.");
    return;
  }

  try {
    const snapshot: Record<string, unknown[]> = {};
    let totalDocs = 0;

    for (const colName of BACKUP_COLLECTIONS) {
      const docs = await mongo.db.collection(colName).find({}).limit(10000).toArray();
      snapshot[colName] = docs;
      totalDocs += docs.length;
    }

    const payload = JSON.stringify({
      createdAt: new Date().toISOString(),
      db: mongo.db.databaseName,
      totalDocs,
      collections: snapshot,
    });
    const gz = gzipSync(Buffer.from(payload, "utf-8"));

    const dateKey = new Date().toISOString().slice(0, 10);
    const key = `backups/hulutera-${dateKey}.json.gz`;

    const s3 = new S3Client({
      accessKeyId,
      secretAccessKey,
      bucket,
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    });

    await s3.file(key).write(gz, { type: "application/gzip" });
    console.log(
      `[backup] Uploaded ${key} (${totalDocs} docs across ${BACKUP_COLLECTIONS.length} collections, ${(gz.length / 1024).toFixed(1)} KB gzip)`
    );
  } finally {
    await mongo.close();
  }
}

if (import.meta.main) {
  main().catch((err) => {
    console.error("[backup] Failed:", err);
    process.exit(1);
  });
}

import { MongoClient, type Db } from "mongodb";

declare global {
  // eslint-disable-next-line no-var
  var __bondasyncMongoPromise: Promise<MongoClient> | undefined;
}

function sanitizeMongoUri(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^["']|["']$/g, "");
  return trimmed.length > 0 ? trimmed : null;
}

export function hasMongoConfig(): boolean {
  return sanitizeMongoUri(process.env.MONGODB_URI) !== null;
}

export async function getMongoDb(): Promise<Db | null> {
  const uri = sanitizeMongoUri(process.env.MONGODB_URI);
  if (!uri) return null;

  if (!globalThis.__bondasyncMongoPromise) {
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
      maxPoolSize: 10,
      minPoolSize: 1,
      compressors: ["zlib"],
    });
    globalThis.__bondasyncMongoPromise = client.connect().catch((err) => {
      globalThis.__bondasyncMongoPromise = undefined;
      throw err;
    });
  }

  const client = await globalThis.__bondasyncMongoPromise;
  const dbName = process.env.MONGODB_DB?.trim() || "bondasync";
  return client.db(dbName);
}

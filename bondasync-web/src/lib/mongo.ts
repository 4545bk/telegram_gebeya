import { MongoClient, type Db } from "mongodb";

declare global {
  // eslint-disable-next-line no-var
  var __bondasyncMongoPromise: Promise<MongoClient> | undefined;
}

export async function getMongoDb(): Promise<Db | null> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) return null;

  if (!globalThis.__bondasyncMongoPromise) {
    const client = new MongoClient(uri);
    globalThis.__bondasyncMongoPromise = client.connect();
  }

  const client = await globalThis.__bondasyncMongoPromise;
  const dbName = process.env.MONGODB_DB?.trim() || "bondasync";
  return client.db(dbName);
}

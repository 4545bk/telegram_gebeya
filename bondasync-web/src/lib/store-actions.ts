import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { invalidateCatalogCache } from "./listings";
import { getMongoDb } from "./mongo";

export interface LocalOverrides {
  soldProductIds: Record<string, { reports: number; updatedAt: string }>;
  removedShops: Record<string, { removedAt: string }>;
  claimRequests: Record<string, { contact: string; requestedAt: string }>;
}

const OVERRIDES_PATH = path.resolve(process.cwd(), "data", "local-overrides.json");

const EMPTY_OVERRIDES: LocalOverrides = {
  soldProductIds: {},
  removedShops: {},
  claimRequests: {},
};

export async function readLocalOverrides(): Promise<LocalOverrides> {
  try {
    const raw = await readFile(OVERRIDES_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<LocalOverrides>;
    return {
      soldProductIds: parsed.soldProductIds ?? {},
      removedShops: parsed.removedShops ?? {},
      claimRequests: parsed.claimRequests ?? {},
    };
  } catch {
    return {
      soldProductIds: {},
      removedShops: {},
      claimRequests: {},
    };
  }
}

async function writeLocalOverrides(data: LocalOverrides): Promise<void> {
  await mkdir(path.dirname(OVERRIDES_PATH), { recursive: true });
  await writeFile(OVERRIDES_PATH, JSON.stringify(data, null, 2), "utf-8");
}

export async function reportProductSold(
  channel: string,
  messageId: number
): Promise<{ status: "sold"; soldReports: number; storage: "mongodb" | "local" }> {
  const normalizedChannel = channel.trim().toLowerCase();
  const db = await getMongoDb();

  if (db) {
    const products = db.collection("products");
    const updated = await products.findOneAndUpdate(
      { channel: normalizedChannel, messageId },
      {
        $inc: { soldReports: 1 },
        $set: { status: "sold", updatedAt: new Date() },
      },
      { returnDocument: "after" }
    );

    invalidateCatalogCache();
    return {
      status: "sold",
      soldReports: typeof updated?.soldReports === "number" ? updated.soldReports : 1,
      storage: "mongodb",
    };
  }

  const overrides = await readLocalOverrides();
  const key = `${normalizedChannel}-${messageId}`;
  const prev = overrides.soldProductIds[key]?.reports ?? 0;
  overrides.soldProductIds[key] = {
    reports: prev + 1,
    updatedAt: new Date().toISOString(),
  };
  await writeLocalOverrides(overrides);
  invalidateCatalogCache();

  return {
    status: "sold",
    soldReports: prev + 1,
    storage: "local",
  };
}

export async function requestShopClaim(
  channel: string,
  contact: string
): Promise<{ claimed: false; requestRecorded: true; storage: "mongodb" | "local" }> {
  const normalizedChannel = channel.trim().toLowerCase();
  const cleanContact = contact.trim().slice(0, 120);
  const db = await getMongoDb();

  if (db) {
    const shops = db.collection("shops");
    const now = new Date();
    await shops.updateOne(
      { telegramHandle: normalizedChannel },
      {
        $set: {
          claimContact: cleanContact,
          claimRequestedAt: now,
          updatedAt: now,
        },
        $setOnInsert: {
          slug: normalizedChannel,
          telegramHandle: normalizedChannel,
          name: `@${normalizedChannel}`,
          bio: null,
          phone: null,
          location: null,
          syncMode: "preview",
          lastMessageId: null,
          claimed: false,
          isActive: true,
          createdAt: now,
        },
      },
      { upsert: true }
    );
    return { claimed: false, requestRecorded: true, storage: "mongodb" };
  }

  const overrides = await readLocalOverrides();
  overrides.claimRequests[normalizedChannel] = {
    contact: cleanContact,
    requestedAt: new Date().toISOString(),
  };
  await writeLocalOverrides(overrides);

  return { claimed: false, requestRecorded: true, storage: "local" };
}

export async function removeShopStorefront(
  channel: string
): Promise<{ removed: true; storage: "mongodb" | "local" }> {
  const normalizedChannel = channel.trim().toLowerCase();
  const db = await getMongoDb();

  if (db) {
    const shops = db.collection("shops");
    const now = new Date();
    await shops.updateOne(
      { telegramHandle: normalizedChannel },
      {
        $set: {
          isActive: false,
          removedAt: now,
          updatedAt: now,
        },
        $setOnInsert: {
          slug: normalizedChannel,
          telegramHandle: normalizedChannel,
          name: `@${normalizedChannel}`,
          bio: null,
          phone: null,
          location: null,
          syncMode: "preview",
          lastMessageId: null,
          claimed: false,
          createdAt: now,
        },
      },
      { upsert: true }
    );
    invalidateCatalogCache();
    return { removed: true, storage: "mongodb" };
  }

  const overrides = await readLocalOverrides();
  overrides.removedShops[normalizedChannel] = {
    removedAt: new Date().toISOString(),
  };
  await writeLocalOverrides(overrides);
  invalidateCatalogCache();

  return { removed: true, storage: "local" };
}

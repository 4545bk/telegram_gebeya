import { MongoClient, type Collection, type Db, type ObjectId } from "mongodb";
import type { Category, Condition, ListingStatus } from "./normalize";

export interface ShopDocument {
  _id?: ObjectId;
  slug: string;
  telegramHandle: string;
  name: string;
  bio: string | null;
  phone: string | null;
  location: string | null;
  syncMode: "preview" | "bot";
  lastMessageId: number | null;
  claimed: boolean;
  isActive: boolean;
  claimContact?: string | null;
  claimRequestedAt?: Date | null;
  removedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProductDocument {
  _id?: ObjectId;
  shopId: ObjectId;
  channel: string;
  telegramChannel: string;
  messageId: number;
  postUrl: string;
  title: string | null;
  rawCaption: string;
  category: Category;
  subCategory: string | null;
  size: string | null;
  brand: string | null;
  color: string | null;
  condition: Condition;
  priceETB: number | null;
  currency: "ETB";
  phone: string | null;
  location: string | null;
  images: string[];
  sourcePhotoCount: number;
  status: ListingStatus;
  soldReports: number;
  postedAt: Date | null;
  viewsRaw: string | null;
  aiExtracted: boolean;
  isProduct: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MongoStore {
  client: MongoClient;
  db: Db;
  shops: Collection<ShopDocument>;
  products: Collection<ProductDocument>;
  close: () => Promise<void>;
}

export async function initMongoStore(): Promise<MongoStore | null> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) return null;

  const dbName = process.env.MONGODB_DB?.trim() || "bondasync";
  const client = new MongoClient(uri);
  await client.connect();

  const db = client.db(dbName);
  const shops = db.collection<ShopDocument>("shops");
  const products = db.collection<ProductDocument>("products");

  await Promise.all([
    shops.createIndex({ slug: 1 }, { unique: true }),
    shops.createIndex({ telegramHandle: 1 }, { unique: true }),
    shops.createIndex({ isActive: 1 }),
    products.createIndex({ channel: 1, messageId: 1 }, { unique: true }),
    products.createIndex({ shopId: 1, postedAt: -1 }),
    products.createIndex({ status: 1, postedAt: -1 }),
    products.createIndex({ priceETB: 1 }),
    products.createIndex({ size: 1 }),
    products.createIndex({ category: 1, postedAt: -1 }),
    products.createIndex({ location: 1 }),
    products.createIndex(
      {
        title: "text",
        brand: "text",
        color: "text",
        location: "text",
        rawCaption: "text",
      },
      { name: "products_search_text" }
    ),
  ]);

  return {
    client,
    db,
    shops,
    products,
    close: () => client.close(),
  };
}

export async function upsertShop(
  store: MongoStore,
  input: {
    channel: string;
    name: string;
    bio: string | null;
    lastMessageId: number | null;
  }
): Promise<ShopDocument & { _id: ObjectId }> {
  const now = new Date();
  const handle = input.channel.toLowerCase();

  const result = await store.shops.findOneAndUpdate(
    { telegramHandle: handle },
    {
      $set: {
        name: input.name || `@${handle}`,
        bio: input.bio,
        updatedAt: now,
        ...(input.lastMessageId !== null ? { lastMessageId: input.lastMessageId } : {}),
      },
      $setOnInsert: {
        slug: handle,
        telegramHandle: handle,
        phone: null,
        location: null,
        syncMode: "preview",
        claimed: false,
        isActive: true,
        createdAt: now,
      },
    },
    { upsert: true, returnDocument: "after" }
  );

  if (!result?._id) {
    throw new Error(`Failed to upsert shop @${handle}`);
  }

  return result as ShopDocument & { _id: ObjectId };
}

export async function getExistingProductsMap(
  store: MongoStore,
  channel: string
): Promise<Map<number, ProductDocument>> {
  const docs = await store.products
    .find({ channel: channel.toLowerCase() })
    .toArray();
  return new Map(docs.map((doc) => [doc.messageId, doc]));
}

export async function upsertProduct(
  store: MongoStore,
  doc: Omit<ProductDocument, "_id" | "createdAt" | "updatedAt" | "soldReports">
): Promise<void> {
  const now = new Date();
  await store.products.updateOne(
    { channel: doc.channel, messageId: doc.messageId },
    {
      $set: {
        ...doc,
        updatedAt: now,
      },
      $setOnInsert: {
        soldReports: 0,
        createdAt: now,
      },
    },
    { upsert: true }
  );
}

export async function markProductStatusAndMeta(
  store: MongoStore,
  channel: string,
  messageId: number,
  updates: {
    status?: "available" | "sold";
    rawCaption?: string;
    viewsRaw?: string | null;
  }
): Promise<boolean> {
  const result = await store.products.updateOne(
    { channel: channel.toLowerCase(), messageId },
    {
      $set: {
        ...updates,
        updatedAt: new Date(),
      },
    }
  );
  return result.modifiedCount > 0;
}

export async function getInactiveShopHandles(store: MongoStore): Promise<Set<string>> {
  const docs = await store.shops
    .find({ isActive: false }, { projection: { telegramHandle: 1 } })
    .toArray();
  return new Set(docs.map((d) => d.telegramHandle.toLowerCase()));
}

export async function getActiveShopHandles(store: MongoStore): Promise<string[]> {
  const docs = await store.shops
    .find({ isActive: { $ne: false } }, { projection: { telegramHandle: 1 } })
    .toArray();
  return docs.map((d) => d.telegramHandle.toLowerCase());
}

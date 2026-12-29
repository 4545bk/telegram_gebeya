import { NextResponse } from "next/server";
import { getMongoDb, hasMongoConfig } from "@/lib/mongo";

export const dynamic = "force-dynamic";

export async function GET() {
  const hasMongoUri = hasMongoConfig();
  const dbName = process.env.MONGODB_DB?.trim() || "bondasync";

  if (!hasMongoUri) {
    return NextResponse.json({
      ok: true,
      hasMongoUri: false,
      dbName,
      dbConnected: false,
      mode: "json-fallback",
    });
  }

  try {
    const db = await getMongoDb();
    if (!db) {
      return NextResponse.json({
        ok: false,
        hasMongoUri: false,
        dbName,
        dbConnected: false,
      });
    }

    await db.command({ ping: 1 });
    const [shopCount, productCount] = await Promise.all([
      db.collection("shops").countDocuments({ isActive: { $ne: false } }),
      db.collection("products").countDocuments({ isProduct: { $ne: false } }),
    ]);

    return NextResponse.json({
      ok: true,
      hasMongoUri: true,
      dbName,
      dbConnected: true,
      shopCount,
      productCount,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        ok: false,
        hasMongoUri: true,
        dbName,
        dbConnected: false,
        error: message.replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, "mongodb$1://***@"),
      },
      { status: 500 }
    );
  }
}

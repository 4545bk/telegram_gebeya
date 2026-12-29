import { NextResponse } from "next/server";
import { removeShopStorefront } from "@/lib/store-actions";

interface RouteContext {
  params: Promise<{ shop: string }>;
}

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { shop } = await context.params;
    const channel = decodeURIComponent(shop).trim().toLowerCase();

    if (!channel) {
      return NextResponse.json({ error: "Invalid shop handle." }, { status: 400 });
    }

    const result = await removeShopStorefront(channel);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to remove store";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

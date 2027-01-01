import sharp from "sharp";

/**
 * Mission 41: Computes a 64-bit perceptual difference hash (dHash, 16 hex chars)
 * from any image buffer using `sharp` (already installed in bondasync-ingest).
 * Enables instant cross-broker duplicate detection when multiple Telegram resellers
 * repost the exact same car or phone photo at different ETB prices.
 */
export async function computeImageDHash(buffer: Buffer): Promise<string | null> {
  try {
    const raw = await sharp(buffer)
      .grayscale()
      .resize(9, 8, { fit: "fill" })
      .raw()
      .toBuffer();

    if (raw.length < 72) return null;

    let bits = BigInt(0);
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const left = raw[y * 9 + x] ?? 0;
        const right = raw[y * 9 + x + 1] ?? 0;
        bits = (bits << BigInt(1)) | (left > right ? BigInt(1) : BigInt(0));
      }
    }
    return bits.toString(16).padStart(16, "0");
  } catch {
    return null;
  }
}

export function hammingDistanceHex(a: string | null | undefined, b: string | null | undefined): number {
  if (!a || !b || a.length !== 16 || b.length !== 16) return 64;
  try {
    let xor = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
    let dist = 0;
    while (xor > BigInt(0)) {
      dist += Number(xor & BigInt(1));
      xor >>= BigInt(1);
    }
    return dist;
  } catch {
    return 64;
  }
}

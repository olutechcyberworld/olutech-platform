import sharp from "sharp";
import { WATERMARK_TILE_HEIGHT, WATERMARK_TILE_PNG_BASE64, WATERMARK_TILE_WIDTH } from "./watermark-tile";

/**
 * Turns a clean private master into the public, watermarked copy. The picture
 * is shrunk to a moderate size first, then the pre-drawn tile is repeated
 * across the whole body at low opacity. The tile is drawn offline (see
 * scripts/make-watermark-tile.py) because the server has no fonts to draw text.
 */

export const PUBLIC_COPY = {
  maxEdge: 1600,
  /** Under the public bucket's 3 MiB file limit, with room to spare. */
  maxBytes: 2_900_000,
  qualities: [80, 70, 60, 50],
  fallbackEdges: [1200, 900],
  /** The tile is scaled with the picture, but never below this share of its size. */
  minTileScale: 0.35,
} as const;

let tileBuffer: Buffer | null = null;
const tile = () => (tileBuffer ??= Buffer.from(WATERMARK_TILE_PNG_BASE64, "base64"));

async function stamp(master: Buffer, edge: number, quality: number): Promise<{ data: Buffer; width: number; height: number }> {
  const base = await sharp(master, { limitInputPixels: 40_000_000 })
    .resize({ width: edge, height: edge, fit: "inside", withoutEnlargement: true })
    .png() // lossless in between, so the picture is compressed with loss only once
    .toBuffer({ resolveWithObject: true });
  const { width, height } = base.info;

  const scale = Math.min(1, Math.max(PUBLIC_COPY.minTileScale, Math.max(width, height) / PUBLIC_COPY.maxEdge));
  let tw = Math.round(WATERMARK_TILE_WIDTH * scale);
  let th = Math.round(WATERMARK_TILE_HEIGHT * scale);
  // A tile larger than the picture cannot be repeated; shrink it to fit.
  const fit = Math.min(1, width / tw, height / th);
  tw = Math.max(8, Math.floor(tw * fit));
  th = Math.max(8, Math.floor(th * fit));
  const tileScaled = await sharp(tile()).resize(tw, th).png().toBuffer();

  const data = await sharp(base.data)
    .composite([{ input: tileScaled, tile: true, blend: "over" }])
    .webp({ quality })
    .toBuffer();
  return { data, width, height };
}

export async function makePublicCopy(master: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  let last: { data: Buffer; width: number; height: number } | null = null;
  for (const edge of [PUBLIC_COPY.maxEdge, ...PUBLIC_COPY.fallbackEdges]) {
    for (const q of PUBLIC_COPY.qualities) {
      last = await stamp(master, edge, q);
      if (last.data.length <= PUBLIC_COPY.maxBytes) return last;
    }
  }
  throw new Error("The watermarked copy is still too large after reducing quality and size");
}

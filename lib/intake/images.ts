import sharp, { type Metadata } from "sharp";
import { INTAKE } from "@/lib/intake/config";

export type RejectCode = "type" | "corrupt" | "too_many_pixels" | "animated" | "too_big";

export class ImageRejected extends Error {
  constructor(
    public readonly code: RejectCode,
    message: string,
  ) {
    super(message);
    this.name = "ImageRejected";
  }
}

export type ImageKind = "jpeg" | "png" | "webp";

/**
 * Gate 1: the first bytes must be a JPEG, PNG or WebP signature. This keeps
 * every other format (SVG, PDF, GIF, TIFF, HEIF, anything) away from the
 * image decoder entirely. The signature only proves the label, which is why
 * gate 2 exists.
 */
export function sniffType(b: Uint8Array): ImageKind | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (
    b.length >= 8 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  ) {
    return "png";
  }
  if (
    b.length >= 12 &&
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) {
    return "webp";
  }
  return null;
}

export type RebuildOptions = {
  maxPixels?: number;
  maxDimension?: number;
  maxOutputBytes?: number;
  /** WebP quality of the first attempt (default 80); later attempts only go lower. */
  quality?: number;
};

/**
 * Gate 2: decode the picture fully and build a BRAND NEW WebP from the
 * pixels alone. Metadata (location, camera, comments), appended data after
 * the end of the image, and anything hidden in unused parts of the file do
 * not survive, because they are never read into the new file. The caller
 * stores only the new file and discards the original.
 */
export async function rebuildImage(
  input: Buffer,
  opts: RebuildOptions = {},
): Promise<{ data: Buffer; width: number; height: number }> {
  const maxPixels = opts.maxPixels ?? INTAKE.maxInputPixels;
  const maxDim = opts.maxDimension ?? INTAKE.maxOutputDimension;
  const maxBytes = opts.maxOutputBytes ?? INTAKE.maxOutputBytesPerFile;
  const q0 = Math.min(100, Math.max(40, Math.round(opts.quality ?? 80)));

  const kind = sniffType(input);
  if (!kind) throw new ImageRejected("type", "Not a JPEG, PNG or WebP image");

  const open = () => sharp(input, { limitInputPixels: maxPixels, failOn: "error" });

  let meta: Metadata;
  try {
    meta = await open().metadata();
  } catch (e) {
    throw mapError(e);
  }
  if (!meta.width || !meta.height) throw new ImageRejected("corrupt", "Image has no size");
  if (meta.width * meta.height > maxPixels) {
    throw new ImageRejected("too_many_pixels", "Image has too many pixels");
  }
  if ((meta.pages ?? 1) > 1) throw new ImageRejected("animated", "Animated images are not accepted");

  const attempts: Array<{ dim: number; quality: number }> = [
    { dim: maxDim, quality: q0 },
    { dim: Math.min(maxDim, 1600), quality: Math.min(q0, 65) },
    { dim: Math.min(maxDim, 1200), quality: Math.min(q0, 50) },
  ];
  for (const a of attempts) {
    try {
      const out = await open()
        .rotate() // apply the EXIF orientation, then drop the tag
        .resize({ width: a.dim, height: a.dim, fit: "inside", withoutEnlargement: true })
        .webp({ quality: a.quality })
        .toBuffer({ resolveWithObject: true });
      if (out.data.length <= maxBytes) {
        return { data: out.data, width: out.info.width, height: out.info.height };
      }
    } catch (e) {
      throw mapError(e);
    }
  }
  throw new ImageRejected("too_big", "Image is too large even after resizing");
}

function mapError(e: unknown): ImageRejected {
  const msg = e instanceof Error ? e.message : String(e);
  if (/pixel limit/i.test(msg)) return new ImageRejected("too_many_pixels", "Image has too many pixels");
  return new ImageRejected("corrupt", "Image could not be read");
}

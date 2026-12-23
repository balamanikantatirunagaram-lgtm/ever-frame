import sharp from "sharp";
import { orientDimensions } from "@/lib/upload-policy";

// Cap decoded pixel count (~100 MP) to guard against decompression bombs.
const SHARP_PIXEL_LIMIT = 100_000_000;

export interface ProcessedVariants {
  width: number;
  height: number;
  thumb320: Buffer;
  thumb640: Buffer;
  thumb1280: Buffer;
  watermark1280?: Buffer;
}

function buildWatermarkSvg(width: number, height: number, label: string): Buffer {
  const safeLabel = label.replace(/[<>&"']/g, "").slice(0, 40) || "Everframe Preview";
  const fontSize = Math.max(18, Math.round(width / 28));
  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <style>
        .wm { fill: rgba(255,255,255,0.42); font-family: Arial, sans-serif; font-weight: 600; font-size: ${fontSize}px; letter-spacing: 2px; }
        .wm-shadow { fill: rgba(0,0,0,0.28); font-family: Arial, sans-serif; font-weight: 600; font-size: ${fontSize}px; letter-spacing: 2px; }
      </style>
      <g transform="rotate(-24 ${width / 2} ${height / 2})">
        <text x="50%" y="32%" text-anchor="middle" class="wm-shadow" dx="2" dy="2">${safeLabel}</text>
        <text x="50%" y="32%" text-anchor="middle" class="wm">${safeLabel}</text>
        <text x="50%" y="55%" text-anchor="middle" class="wm-shadow" dx="2" dy="2">${safeLabel}</text>
        <text x="50%" y="55%" text-anchor="middle" class="wm">${safeLabel}</text>
        <text x="50%" y="78%" text-anchor="middle" class="wm-shadow" dx="2" dy="2">${safeLabel}</text>
        <text x="50%" y="78%" text-anchor="middle" class="wm">${safeLabel}</text>
      </g>
    </svg>
  `;
  return Buffer.from(svg);
}

/**
 * Decodes source bytes, auto-orients, strips EXIF/GPS metadata,
 * generates 320/640/1280 px WebP thumbnails, and optionally a watermarked preview.
 */
export async function processImageVariants(
  input: Buffer,
  options?: { watermarkText?: string },
): Promise<ProcessedVariants> {
  const meta = await sharp(input, { failOn: "error", limitInputPixels: SHARP_PIXEL_LIMIT }).metadata();

  // metadata() reports stored dimensions before rotate() bakes EXIF orientation in.
  const oriented = orientDimensions(meta.width ?? 0, meta.height ?? 0, meta.orientation);
  const width = oriented.width;
  const height = oriented.height;
  if (width < 1 || height < 1 || width > 20000 || height > 20000) {
    throw new Error("Invalid image dimensions");
  }

  const [thumb320, thumb640, thumb1280] = await Promise.all([
    sharp(input, { failOn: "error", limitInputPixels: SHARP_PIXEL_LIMIT })
      .rotate()
      .resize({ width: 320, withoutEnlargement: true })
      .webp({ quality: 76 })
      .toBuffer(),
    sharp(input, { failOn: "error", limitInputPixels: SHARP_PIXEL_LIMIT })
      .rotate()
      .resize({ width: 640, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer(),
    sharp(input, { failOn: "error", limitInputPixels: SHARP_PIXEL_LIMIT })
      .rotate()
      .resize({ width: 1280, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer(),
  ]);

  let watermark1280: Buffer | undefined;
  if (options?.watermarkText) {
    const wmMeta = await sharp(thumb1280).metadata();
    const w = wmMeta.width ?? 640;
    const h = wmMeta.height ?? 480;
    const overlay = buildWatermarkSvg(w, h, options.watermarkText);
    watermark1280 = await sharp(thumb1280)
      .composite([{ input: overlay, gravity: "center" }])
      .webp({ quality: 82 })
      .toBuffer();
  }

  return {
    width,
    height,
    thumb320,
    thumb640,
    thumb1280,
    watermark1280,
  };
}

/**
 * Re-encodes originals without EXIF/GPS/camera serial metadata while baking orientation in.
 */
export async function stripImageMetadata(
  input: Buffer,
  mime: "image/jpeg" | "image/png" | "image/webp",
): Promise<Buffer> {
  const pipeline = sharp(input, { failOn: "error", limitInputPixels: SHARP_PIXEL_LIMIT }).rotate();
  if (mime === "image/jpeg") return pipeline.jpeg({ quality: 92 }).toBuffer();
  if (mime === "image/png") return pipeline.png({ compressionLevel: 6 }).toBuffer();
  return pipeline.webp({ quality: 90 }).toBuffer();
}

export async function renderWatermarkDerivative(input: Buffer, label: string): Promise<Buffer> {
  const base = await sharp(input, { failOn: "error", limitInputPixels: SHARP_PIXEL_LIMIT })
    .rotate()
    .resize({ width: 1280, withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer();
  const meta = await sharp(base).metadata();
  const overlay = buildWatermarkSvg(meta.width ?? 640, meta.height ?? 480, label);
  return sharp(base).composite([{ input: overlay, gravity: "center" }]).webp({ quality: 82 }).toBuffer();
}

export type PhotoKeys = {
  original_filename?: string | null;
  original_key?: string | null;
  thumb_320_key?: string | null;
  thumb_640_key?: string | null;
  thumb_1280_key?: string | null;
  watermark_key?: string | null;
};

export type WatermarkFlags = {
  watermark_previews: boolean;
  watermark_downloads: boolean;
};

export type PreviewResolution = {
  thumbKey: string | null;
  previewKey: string | null;
  watermarkPending: boolean;
};

export type DownloadResolution = {
  key: string | null;
  filename: string | null;
  pending: boolean;
  blocked: boolean;
};

export function resolvePreviewKeys(photo: PhotoKeys, flags: WatermarkFlags): PreviewResolution {
  if (flags.watermark_previews) {
    if (photo.watermark_key) {
      return { thumbKey: photo.watermark_key, previewKey: photo.watermark_key, watermarkPending: false };
    }
    const tiny = photo.thumb_320_key ?? null;
    return { thumbKey: tiny, previewKey: tiny, watermarkPending: true };
  }
  return {
    thumbKey: photo.thumb_640_key ?? photo.thumb_320_key ?? null,
    previewKey: photo.thumb_1280_key ?? photo.thumb_640_key ?? null,
    watermarkPending: false,
  };
}

export function resolveDownloadTarget(photo: PhotoKeys, flags: WatermarkFlags): DownloadResolution {
  const originalName = photo.original_filename ?? "photo.jpg";
  if (flags.watermark_downloads) {
    if (photo.watermark_key) {
      return {
        key: photo.watermark_key,
        filename: withWebpExtension(originalName),
        pending: false,
        blocked: false,
      };
    }
    return { key: null, filename: null, pending: true, blocked: true };
  }
  const key = photo.original_key ?? photo.thumb_1280_key ?? null;
  if (!key) return { key: null, filename: null, pending: false, blocked: true };
  return { key, filename: originalName, pending: false, blocked: false };
}

export function withWebpExtension(filename: string): string {
  const base = filename.replace(/\.[a-z0-9]+$/i, "").trim();
  return `${base || "photo"}.webp`;
}

export function watermarkLabelFor(event: { studio_name?: string | null; title?: string | null }): string {
  const studio = (event.studio_name ?? "").trim();
  const title = (event.title ?? "").trim();
  return studio || title || "Everframe";
}

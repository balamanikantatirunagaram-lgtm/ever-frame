import crypto from "node:crypto";
import { getServerEnv, isR2Configured } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";
import {
  detectImageMimeFromBytes,
  sanitizeFilename,
  sha256Hex,
} from "@/lib/security";
import { putR2Object } from "@/lib/r2";
import { processImageVariants } from "@/lib/images";

const PICKER_API = "https://photospicker.googleapis.com/v1";
const OAUTH_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_IMPORT_PER_BATCH = 50;

export const PHOTOS_PICKER_SCOPE = "https://www.googleapis.com/auth/photospicker.mediaitems.readonly";
export const PHOTOS_TOKEN_COOKIE = "ef_gphotos_tok";

export interface PickerSession {
  id: string;
  pickerUri: string;
  mediaItemsSet?: boolean;
  pollingConfig?: {
    pollInterval?: string;
    timeoutIn?: string;
  };
}

export interface PickedMediaItem {
  id: string;
  type: "TYPE_UNSPECIFIED" | "PHOTO" | "VIDEO";
  mediaFile?: {
    baseUrl?: string;
    mimeType?: string;
    filename?: string;
    mediaFileMetadata?: {
      width?: number;
      height?: number;
    };
  };
}

export function buildPhotosPickerAuthUrl(state: string): string {
  const env = getServerEnv();
  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: env.googleRedirectUri,
    response_type: "code",
    scope: PHOTOS_PICKER_SCOPE,
    access_type: "online",
    prompt: "select_account",
    state,
  });
  return `${OAUTH_AUTH_URL}?${params.toString()}`;
}

export async function exchangePhotosPickerCode(code: string): Promise<{
  accessToken: string;
  expiresIn: number;
}> {
  const env = getServerEnv();
  const res = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      redirect_uri: env.googleRedirectUri,
      grant_type: "authorization_code",
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error_description || data.error || "Failed to exchange Google OAuth code");
  }
  return {
    accessToken: data.access_token,
    expiresIn: Number(data.expires_in ?? 3600),
  };
}

export async function createPickerSession(accessToken: string): Promise<PickerSession> {
  const res = await fetch(`${PICKER_API}/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.id || !data?.pickerUri) {
    throw new Error(
      data?.error?.message ||
        "Could not start Google Photos Picker. Make sure the Google Photos Picker API is enabled in Google Cloud Console.",
    );
  }
  return data as PickerSession;
}

export async function getPickerSession(accessToken: string, sessionId: string): Promise<PickerSession> {
  const res = await fetch(`${PICKER_API}/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || "Google Photos session expired or could not be checked.");
  }
  return data as PickerSession;
}

export async function deletePickerSession(accessToken: string, sessionId: string): Promise<void> {
  await fetch(`${PICKER_API}/sessions/${encodeURIComponent(sessionId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  }).catch(() => undefined);
}

export async function listPickedMediaItems(
  accessToken: string,
  sessionId: string,
): Promise<PickedMediaItem[]> {
  const items: PickedMediaItem[] = [];
  let pageToken: string | undefined;

  do {
    const qs = new URLSearchParams({ sessionId, pageSize: "100" });
    if (pageToken) qs.set("pageToken", pageToken);
    const res = await fetch(`${PICKER_API}/mediaItems?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || "Failed to list selected Google Photos items.");
    }
    if (Array.isArray(data.mediaItems)) {
      items.push(...(data.mediaItems as PickedMediaItem[]));
    }
    pageToken = typeof data.nextPageToken === "string" ? data.nextPageToken : undefined;
  } while (pageToken && items.length < MAX_IMPORT_PER_BATCH);

  return items.slice(0, MAX_IMPORT_PER_BATCH);
}

async function downloadPickedPhoto(accessToken: string, baseUrl: string): Promise<Buffer> {
  const res = await fetch(`${baseUrl}=d`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Google Photos download failed (${res.status})`);
  }
  const lenHeader = Number(res.headers.get("content-length") ?? "0");
  if (lenHeader > MAX_FILE_BYTES) {
    throw new Error("Photo exceeds 25 MB limit");
  }
  const arr = await res.arrayBuffer();
  if (arr.byteLength > MAX_FILE_BYTES) {
    throw new Error("Photo exceeds 25 MB limit");
  }
  return Buffer.from(arr);
}

export interface PhotosImportSummary {
  imported: number;
  skipped: number;
  failed: number;
  totalPicked: number;
  errors: string[];
}

/**
 * Downloads photos picked via the official Google Photos Picker API, deduplicates
 * against existing event photos, generates WebP variants + optional watermark,
 * uploads to R2, and cleans up the Picker session.
 */
export async function importPickedPhotosToEvent(params: {
  eventId: string;
  ownerId: string;
  accessToken: string;
  sessionId: string;
}): Promise<PhotosImportSummary> {
  if (!isR2Configured()) {
    throw new Error("Cloudflare R2 storage is not configured.");
  }

  const service = createServiceSupabase();
  const [{ data: event }, { data: ownerProfile }] = await Promise.all([
    service
      .from("events")
      .select("id, owner_id, title, studio_name, watermark_previews, watermark_downloads")
      .eq("id", params.eventId)
      .eq("owner_id", params.ownerId)
      .maybeSingle(),
    service
      .from("profiles")
      .select("storage_quota_bytes, storage_used_bytes")
      .eq("id", params.ownerId)
      .single(),
  ]);

  if (!event) {
    throw new Error("Event not found");
  }

  const quotaBytes = Number(ownerProfile?.storage_quota_bytes ?? 10737418240);
  let usedBytes = Number(ownerProfile?.storage_used_bytes ?? 0);
  const watermarkLabel =
    event.watermark_previews || event.watermark_downloads
      ? event.studio_name || event.title || "Everframe"
      : undefined;

  const picked = await listPickedMediaItems(params.accessToken, params.sessionId);
  const summary: PhotosImportSummary = {
    imported: 0,
    skipped: 0,
    failed: 0,
    totalPicked: picked.length,
    errors: [],
  };

  for (const item of picked) {
    try {
      if (item.type === "VIDEO" || !item.mediaFile?.baseUrl) {
        summary.skipped += 1;
        continue;
      }

      const sourceFileId = `gphotos:${item.id}`;
      const { data: existingSource } = await service
        .from("photos")
        .select("id")
        .eq("event_id", params.eventId)
        .eq("source_file_id", sourceFileId)
        .neq("status", "removed")
        .maybeSingle();

      if (existingSource) {
        summary.skipped += 1;
        continue;
      }

      const rawBuffer = await downloadPickedPhoto(params.accessToken, item.mediaFile.baseUrl);
      if (usedBytes + rawBuffer.byteLength > quotaBytes) {
        summary.failed += 1;
        summary.errors.push("Storage quota exceeded");
        break;
      }

      const detectedMime = detectImageMimeFromBytes(rawBuffer);
      if (!detectedMime) {
        summary.skipped += 1;
        continue;
      }

      const contentHash = sha256Hex(rawBuffer);
      const { data: dupHash } = await service
        .from("photos")
        .select("id")
        .eq("event_id", params.eventId)
        .eq("content_hash", contentHash)
        .neq("status", "removed")
        .maybeSingle();

      if (dupHash) {
        summary.skipped += 1;
        continue;
      }

      const variants = await processImageVariants(rawBuffer, { watermarkText: watermarkLabel });
      const photoId = crypto.randomUUID();
      const safeName = sanitizeFilename(item.mediaFile.filename || `${item.id}.jpg`);
      const originalKey = `events/${params.eventId}/originals/${photoId}-${safeName}`;
      const thumb320Key = `events/${params.eventId}/thumbs/${photoId}-320.webp`;
      const thumb640Key = `events/${params.eventId}/thumbs/${photoId}-640.webp`;
      const thumb1280Key = `events/${params.eventId}/thumbs/${photoId}-1280.webp`;
      const watermarkKey = variants.watermark1280
        ? `events/${params.eventId}/watermarks/${photoId}-1280.webp`
        : null;

      await Promise.all([
        putR2Object(originalKey, rawBuffer, detectedMime),
        putR2Object(thumb320Key, variants.thumb320, "image/webp"),
        putR2Object(thumb640Key, variants.thumb640, "image/webp"),
        putR2Object(thumb1280Key, variants.thumb1280, "image/webp"),
        watermarkKey && variants.watermark1280
          ? putR2Object(watermarkKey, variants.watermark1280, "image/webp")
          : Promise.resolve(),
      ]);

      const { error: insertErr } = await service.from("photos").insert({
        id: photoId,
        event_id: params.eventId,
        owner_id: params.ownerId,
        source: "drive",
        source_file_id: sourceFileId,
        source_version: "picker",
        content_hash: contentHash,
        original_filename: safeName,
        mime_type: detectedMime,
        file_size_bytes: rawBuffer.byteLength,
        width: variants.width,
        height: variants.height,
        original_key: originalKey,
        thumb_320_key: thumb320Key,
        thumb_640_key: thumb640Key,
        thumb_1280_key: thumb1280Key,
        watermark_key: watermarkKey,
        status: "visible",
      });

      if (insertErr) {
        summary.failed += 1;
        summary.errors.push(insertErr.message.slice(0, 120));
        continue;
      }

      usedBytes += rawBuffer.byteLength;
      summary.imported += 1;
    } catch (err) {
      summary.failed += 1;
      if (summary.errors.length < 5) {
        summary.errors.push(err instanceof Error ? err.message.slice(0, 120) : "Import error");
      }
    }
  }

  await deletePickerSession(params.accessToken, params.sessionId);
  return summary;
}

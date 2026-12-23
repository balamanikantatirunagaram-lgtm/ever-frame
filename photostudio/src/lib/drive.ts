import crypto from "node:crypto";
import { getServerEnv, isR2Configured } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";
import {
  decryptSecret,
  detectImageMimeFromBytes,
  sanitizeFilename,
  sha256Hex,
} from "@/lib/security";
import { deleteR2Objects, putR2Object } from "@/lib/r2";
import { processImageVariants } from "@/lib/images";
import { backoffMs, classifyDriveError } from "@/lib/drive-errors";

const DRIVE_API = "https://www.googleapis.com/drive/v3";
const OAUTH_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const SUPPORTED_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const FOLDER_MIME = "application/vnd.google-apps.folder";
const MAX_FILE_BYTES = 25 * 1024 * 1024;

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  md5Checksum?: string;
  modifiedTime?: string;
  trashed?: boolean;
  parents?: string[];
}

export class DriveRateLimitError extends Error {
  retryAfterMs: number | null;
  constructor(message: string, retryAfterMs: number | null = null) {
    super(message);
    this.name = "DriveRateLimitError";
    this.retryAfterMs = retryAfterMs;
  }
}

export class SyncAlreadyRunningError extends Error {
  constructor() {
    super("A Drive sync for this event is already running.");
    this.name = "SyncAlreadyRunningError";
  }
}

export class DriveAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DriveAuthError";
  }
}

export function extractDriveFolderId(url: string): string | null {
  const trimmed = url.trim();
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (folderMatch) return folderMatch[1];
  const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (queryMatch) return queryMatch[1];
  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) return trimmed;
  return null;
}

export function buildDriveAuthUrl(state: string): string {
  const env = getServerEnv();
  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: env.googleRedirectUri,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/drive.readonly",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `${OAUTH_AUTH_URL}?${params.toString()}`;
}

export async function exchangeDriveCode(code: string): Promise<{
  accessToken: string;
  refreshToken?: string;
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
    refreshToken: data.refresh_token,
    expiresIn: Number(data.expires_in ?? 3600),
  };
}

export async function refreshDriveAccessToken(refreshToken: string): Promise<string> {
  const env = getServerEnv();
  const res = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    if (data.error === "invalid_grant") {
      throw new DriveAuthError("Google Drive permission expired or was revoked. Please reconnect.");
    }
    throw new Error(data.error_description || data.error || "Failed to refresh Drive token");
  }
  return data.access_token;
}

async function driveGetJson<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    const classified = classifyDriveError(res.status, errText, res.headers.get("retry-after"));
    if (classified.kind === "auth") {
      throw new DriveAuthError(
        res.status === 401
          ? "Google Drive authorization expired. Please reconnect."
          : `Google Drive access denied: ${errText.slice(0, 160)}`,
      );
    }
    if (classified.kind === "rate_limit") {
      throw new DriveRateLimitError(
        `Google Drive rate limit reached${classified.reason ? ` (${classified.reason})` : ""}. This retries on its own; no need to reconnect.`,
        classified.retryAfterMs,
      );
    }
    throw new Error(`Drive API ${res.status}: ${errText.slice(0, 200)}`);
  }
  return res.json() as Promise<T>;
}

export async function fetchFolderMetadata(
  accessToken: string,
  folderId: string,
): Promise<{ id: string; name: string; mimeType: string }> {
  const url = `${DRIVE_API}/files/${encodeURIComponent(folderId)}?fields=id,name,mimeType,trashed&supportsAllDrives=true`;
  const data = await driveGetJson<{ id: string; name: string; mimeType: string; trashed?: boolean }>(
    url,
    accessToken,
  );
  if (data.trashed) {
    throw new Error("The selected Google Drive folder is in the trash.");
  }
  if (data.mimeType !== FOLDER_MIME) {
    throw new Error("The selected Google Drive link is not a folder.");
  }
  return data;
}

export async function getStartPageToken(accessToken: string): Promise<string> {
  const data = await driveGetJson<{ startPageToken: string }>(
    `${DRIVE_API}/changes/startPageToken?supportsAllDrives=true`,
    accessToken,
  );
  return data.startPageToken;
}

export async function collectFolderTreeIds(
  accessToken: string,
  rootFolderId: string,
  includeNested: boolean,
): Promise<Set<string>> {
  const allowed = new Set<string>([rootFolderId]);
  if (!includeNested) return allowed;

  const queue: string[] = [rootFolderId];
  let safety = 0;
  while (queue.length > 0 && safety < 50) {
    safety += 1;
    const parentId = queue.shift()!;
    let pageToken: string | undefined;
    do {
      const q = `'${parentId}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`;
      const params = new URLSearchParams({
        q,
        fields: "nextPageToken,files(id)",
        pageSize: "100",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true",
        ...(pageToken ? { pageToken } : {}),
      });
      const res = await driveGetJson<{ nextPageToken?: string; files?: { id: string }[] }>(
        `${DRIVE_API}/files?${params.toString()}`,
        accessToken,
      );
      for (const f of res.files ?? []) {
        if (!allowed.has(f.id)) {
          allowed.add(f.id);
          queue.push(f.id);
        }
      }
      pageToken = res.nextPageToken;
    } while (pageToken);
  }

  return allowed;
}

export async function listFolderImages(
  accessToken: string,
  folderIds: Set<string>,
): Promise<DriveFileMeta[]> {
  const results: DriveFileMeta[] = [];
  const mimeClause = "(mimeType = 'image/jpeg' or mimeType = 'image/png' or mimeType = 'image/webp')";

  for (const folderId of folderIds) {
    let pageToken: string | undefined;
    do {
      const q = `'${folderId}' in parents and ${mimeClause} and trashed = false`;
      const params = new URLSearchParams({
        q,
        fields: "nextPageToken,files(id,name,mimeType,size,md5Checksum,modifiedTime,trashed,parents)",
        pageSize: "100",
        supportsAllDrives: "true",
        includeItemsFromAllDrives: "true",
        ...(pageToken ? { pageToken } : {}),
      });
      const res = await driveGetJson<{ nextPageToken?: string; files?: DriveFileMeta[] }>(
        `${DRIVE_API}/files?${params.toString()}`,
        accessToken,
      );
      results.push(...(res.files ?? []));
      pageToken = res.nextPageToken;
    } while (pageToken);
  }

  return results;
}

export async function listChanges(
  accessToken: string,
  startPageToken: string,
): Promise<{
  changes: { fileId: string; removed?: boolean; file?: DriveFileMeta }[];
  newStartPageToken: string;
}> {
  const allChanges: { fileId: string; removed?: boolean; file?: DriveFileMeta }[] = [];
  let token: string | undefined = startPageToken;
  let newStartPageToken = startPageToken;

  while (token) {
    const params: URLSearchParams = new URLSearchParams({
      pageToken: token,
      pageSize: "100",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      fields:
        "nextPageToken,newStartPageToken,changes(fileId,removed,file(id,name,mimeType,size,md5Checksum,modifiedTime,trashed,parents))",
    });
    const res: {
      nextPageToken?: string;
      newStartPageToken?: string;
      changes?: { fileId: string; removed?: boolean; file?: DriveFileMeta }[];
    } = await driveGetJson(`${DRIVE_API}/changes?${params.toString()}`, accessToken);

    allChanges.push(...(res.changes ?? []));
    if (res.newStartPageToken) newStartPageToken = res.newStartPageToken;
    token = res.nextPageToken;
  }

  return { changes: allChanges, newStartPageToken };
}

export async function downloadDriveFile(accessToken: string, fileId: string): Promise<Buffer> {
  const res = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!res.ok) {
    throw new Error(`Failed to download Drive file ${fileId} (${res.status})`);
  }
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_FILE_BYTES) {
    throw new Error("File exceeds 25 MB limit");
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength > MAX_FILE_BYTES) {
    throw new Error("File exceeds 25 MB limit");
  }
  return buf;
}

export async function registerWatchChannel(
  accessToken: string,
  pageToken: string,
): Promise<{ channelId: string; resourceId: string; expiresAt: string } | null> {
  const env = getServerEnv();
  const baseUrl = env.publicEventBaseUrl.replace(/\/$/, "");
  // Google requires a public HTTPS endpoint for push notifications
  if (!baseUrl.startsWith("https://") || !env.driveWebhookSecret) {
    return null;
  }

  const channelId = crypto.randomUUID();
  const expirationMs = Date.now() + 6 * 24 * 60 * 60 * 1000; // 6 days (max 7)
  const webhookUrl = `${baseUrl}/api/integrations/google-drive/webhook`;

  const res = await fetch(`${DRIVE_API}/changes/watch?pageToken=${encodeURIComponent(pageToken)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      id: channelId,
      type: "web_hook",
      address: webhookUrl,
      token: env.driveWebhookSecret,
      expiration: String(expirationMs),
    }),
  });

  if (!res.ok) return null;
  const data = (await res.json()) as { id: string; resourceId: string; expiration?: string };
  return {
    channelId: data.id,
    resourceId: data.resourceId,
    expiresAt: new Date(Number(data.expiration ?? expirationMs)).toISOString(),
  };
}

export async function stopWatchChannel(
  accessToken: string,
  channelId: string,
  resourceId: string,
): Promise<void> {
  await fetch(`${DRIVE_API}/channels/stop`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ id: channelId, resourceId }),
  }).catch(() => undefined);
}

export async function ensureDriveWatch(
  eventId: string,
): Promise<{ renewed: boolean; expiresAt?: string; reason?: string }> {
  const service = createServiceSupabase();
  const { data: conn } = await service
    .from("drive_connections")
    .select("*")
    .eq("event_id", eventId)
    .maybeSingle();

  if (!conn || !conn.encrypted_refresh_token) return { renewed: false, reason: "not_connected" };
  if (conn.status === "paused" || conn.status === "disconnected") {
    return { renewed: false, reason: "inactive" };
  }
  if (!conn.change_page_token) return { renewed: false, reason: "no_page_token" };

  const expiresAt = conn.watch_expires_at ? new Date(conn.watch_expires_at).getTime() : 0;
  const dayMs = 24 * 60 * 60 * 1000;
  if (expiresAt - Date.now() > dayMs) {
    return { renewed: false, expiresAt: conn.watch_expires_at ?? undefined };
  }

  const accessToken = await refreshDriveAccessToken(decryptSecret(conn.encrypted_refresh_token));
  const watch = await registerWatchChannel(accessToken, conn.change_page_token).catch(() => null);
  if (!watch) return { renewed: false, reason: "register_failed" };

  if (conn.watch_channel_id && conn.watch_resource_id) {
    await stopWatchChannel(accessToken, conn.watch_channel_id, conn.watch_resource_id).catch(
      () => undefined,
    );
  }

  await service
    .from("drive_connections")
    .update({
      watch_channel_id: watch.channelId,
      watch_resource_id: watch.resourceId,
      watch_expires_at: watch.expiresAt,
    })
    .eq("event_id", eventId);

  return { renewed: true, expiresAt: watch.expiresAt };
}

export interface SyncSummary {
  imported: number;
  skipped: number;
  removed: number;
  failed: number;
  status: string;
}

export async function syncEventDrive(
  eventId: string,
  mode: "backfill" | "delta" | "manual" = "manual",
): Promise<SyncSummary> {
  const service = createServiceSupabase();

  const [{ data: conn }, { data: event }] = await Promise.all([
    service.from("drive_connections").select("*").eq("event_id", eventId).maybeSingle(),
    service
      .from("events")
      .select("id, owner_id, title, studio_name, watermark_previews, allow_face_search")
      .eq("id", eventId)
      .maybeSingle(),
  ]);

  if (!conn || !event) {
    throw new Error("Drive connection or event not found");
  }
  if (!conn.encrypted_refresh_token) {
    throw new Error("Google Drive is not authorized yet. Click Connect Google Drive first.");
  }
  if (!isR2Configured()) {
    throw new Error("Cloudflare R2 storage is not configured.");
  }

  const staleBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: claimed } = await service
    .from("drive_connections")
    .update({ status: "syncing", syncing_at: new Date().toISOString() })
    .eq("event_id", eventId)
    .or(`status.neq.syncing,syncing_at.is.null,syncing_at.lt.${staleBefore}`)
    .select("id");

  if (!claimed || claimed.length === 0) {
    throw new SyncAlreadyRunningError();
  }

  const summary: SyncSummary = { imported: 0, skipped: 0, removed: 0, failed: 0, status: "connected" };

  try {
    const refreshToken = decryptSecret(conn.encrypted_refresh_token);
    const accessToken = await refreshDriveAccessToken(refreshToken);

    // Fetch owner's quota
    const [{ data: ownerProfile }, { data: usageRows }] = await Promise.all([
      service.from("profiles").select("storage_quota_bytes").eq("id", event.owner_id).single(),
      service.from("photos").select("file_size_bytes").eq("owner_id", event.owner_id).neq("status", "removed"),
    ]);
    const quotaBytes = Number(ownerProfile?.storage_quota_bytes ?? 10737418240);
    let usedBytes = (usageRows ?? []).reduce((s, r) => s + Number(r.file_size_bytes ?? 0), 0);

    // Capture startPageToken BEFORE backfill scan so mid-scan additions aren't missed
    let nextPageToken: string = conn.change_page_token || "";
    if (!nextPageToken) {
      nextPageToken = await getStartPageToken(accessToken);
    }

    const allowedFolders = await collectFolderTreeIds(
      accessToken,
      conn.folder_id,
      Boolean(conn.include_nested_folders),
    );

    const filesToImport: DriveFileMeta[] = [];
    const removedFileIds: string[] = [];

    if (mode === "delta" && conn.change_page_token) {
      const delta = await listChanges(accessToken, conn.change_page_token);
      nextPageToken = delta.newStartPageToken;
      for (const ch of delta.changes) {
        if (ch.removed || ch.file?.trashed) {
          removedFileIds.push(ch.fileId);
          continue;
        }
        const f = ch.file;
        if (!f || !SUPPORTED_MIMES.has(f.mimeType)) continue;
        const inFolder = (f.parents ?? []).some((pid) => allowedFolders.has(pid));
        if (inFolder) {
          filesToImport.push(f);
        } else {
          // If it previously lived in this event and was moved out, hide it
          removedFileIds.push(f.id);
        }
      }
    } else {
      const listed = await listFolderImages(accessToken, allowedFolders);
      filesToImport.push(...listed);
      // Reconcile any previously imported Drive files that are no longer in the folder
      if (mode === "manual") {
        const listedIds = new Set(listed.map((f) => f.id));
        const { data: existingDrivePhotos } = await service
          .from("photos")
          .select("source_file_id")
          .eq("event_id", eventId)
          .eq("source", "drive")
          .neq("status", "removed");
        for (const p of existingDrivePhotos ?? []) {
          if (p.source_file_id && !listedIds.has(p.source_file_id)) {
            removedFileIds.push(p.source_file_id);
          }
        }
      }
    }

    // Hide removed files promptly
    if (removedFileIds.length > 0) {
      const { data: toHide } = await service
        .from("photos")
        .select("id, original_key, thumb_320_key, thumb_640_key, thumb_1280_key, watermark_key")
        .eq("event_id", eventId)
        .eq("source", "drive")
        .in("source_file_id", removedFileIds)
        .neq("status", "removed");

      for (const row of toHide ?? []) {
        await service
          .from("photos")
          .update({ status: "removed", deleted_at: new Date().toISOString() })
          .eq("id", row.id);
        await deleteR2Objects([
          row.original_key,
          row.thumb_320_key,
          row.thumb_640_key,
          row.thumb_1280_key,
          row.watermark_key,
        ]).catch(() => undefined);
        summary.removed += 1;
      }
    }

    // Import new/updated images (cap single sync batch at 30 files to keep request bounded)
    const batch = filesToImport.slice(0, 30);
    const watermarkLabel = event.watermark_previews
      ? event.studio_name || event.title || "Everframe"
      : undefined;

    for (const file of batch) {
      const version = file.md5Checksum || file.modifiedTime || "";
      const { data: existing } = await service
        .from("photos")
        .select("id, source_version, status")
        .eq("event_id", eventId)
        .eq("source", "drive")
        .eq("source_file_id", file.id)
        .neq("status", "removed")
        .maybeSingle();

      if (existing && existing.source_version === version) {
        summary.skipped += 1;
        continue;
      }

      const sizeHint = Number(file.size ?? 0);
      if (sizeHint > MAX_FILE_BYTES) {
        summary.skipped += 1;
        continue;
      }

      const idempotencyKey = `drive:${eventId}:${file.id}:${version}`;
      try {
        const rawBuffer = await downloadDriveFile(accessToken, file.id);
        if (usedBytes + rawBuffer.byteLength > quotaBytes) {
          throw new Error("Storage quota exceeded during Drive sync");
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
          .eq("event_id", eventId)
          .eq("content_hash", contentHash)
          .neq("status", "removed")
          .maybeSingle();

        if (dupHash && dupHash.id !== existing?.id) {
          summary.skipped += 1;
          continue;
        }

        const variants = await processImageVariants(rawBuffer, { watermarkText: watermarkLabel });
        const photoId = existing?.id ?? crypto.randomUUID();
        const safeName = sanitizeFilename(file.name);
        const originalKey = `events/${eventId}/originals/${photoId}-${safeName}`;
        const thumb320Key = `events/${eventId}/thumbs/${photoId}-320.webp`;
        const thumb640Key = `events/${eventId}/thumbs/${photoId}-640.webp`;
        const thumb1280Key = `events/${eventId}/thumbs/${photoId}-1280.webp`;
        const watermarkKey = variants.watermark1280
          ? `events/${eventId}/watermarks/${photoId}-1280.webp`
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

        if (existing) {
          await service
            .from("photos")
            .update({
              source_version: version,
              content_hash: contentHash,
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
              error_message: null,
            })
            .eq("id", existing.id);
        } else {
          await service.from("photos").insert({
            id: photoId,
            event_id: eventId,
            owner_id: event.owner_id,
            source: "drive",
            source_file_id: file.id,
            source_version: version,
            content_hash: contentHash,
            original_filename: file.name.slice(0, 200),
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
        }

        usedBytes += rawBuffer.byteLength;
        await service.from("ingest_jobs").upsert(
          {
            event_id: eventId,
            photo_id: photoId,
            job_type: mode === "delta" ? "drive_delta" : "drive_backfill",
            source: "drive",
            idempotency_key: idempotencyKey,
            state: "completed",
            attempts: 1,
            sanitized_error: null,
          },
          { onConflict: "idempotency_key" },
        );

        if (event.allow_face_search) {
          await service.from("ingest_jobs").upsert(
            {
              event_id: eventId,
              photo_id: photoId,
              job_type: "face_index",
              source: "drive",
              idempotency_key: `face_index:${photoId}`,
              state: "queued",
              payload: { original_key: originalKey },
            },
            { onConflict: "idempotency_key" },
          );
        }

        summary.imported += 1;
      } catch (err) {
        summary.failed += 1;
        const msg = err instanceof Error ? err.message : "Drive import error";
        await service.from("ingest_jobs").upsert(
          {
            event_id: eventId,
            job_type: mode === "delta" ? "drive_delta" : "drive_backfill",
            source: "drive",
            idempotency_key: idempotencyKey,
            state: "failed",
            attempts: 1,
            sanitized_error: msg.slice(0, 240),
          },
          { onConflict: "idempotency_key" },
        );
      }
    }

    // Attempt watch channel registration/renewal if HTTPS public URL is configured
    let watchUpdates: Record<string, unknown> = {};
    const shouldRenew =
      !conn.watch_channel_id ||
      !conn.watch_expires_at ||
      new Date(conn.watch_expires_at).getTime() - Date.now() < 24 * 60 * 60 * 1000;

    if (shouldRenew) {
      const watch = await registerWatchChannel(accessToken, nextPageToken).catch(() => null);
      if (watch) {
        if (conn.watch_channel_id && conn.watch_resource_id) {
          await stopWatchChannel(accessToken, conn.watch_channel_id, conn.watch_resource_id).catch(
            () => undefined,
          );
        }
        watchUpdates = {
          watch_channel_id: watch.channelId,
          watch_resource_id: watch.resourceId,
          watch_expires_at: watch.expiresAt,
        };
      }
    }

    const { count: driveCount } = await service
      .from("photos")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .eq("source", "drive")
      .neq("status", "removed");

    const remainingHint =
      filesToImport.length > batch.length
        ? `Imported batch of ${batch.length}; click Sync now to import remaining ${filesToImport.length - batch.length} file(s).`
        : null;

    await service
      .from("drive_connections")
      .update({
        status: "connected",
        change_page_token: nextPageToken,
        file_count_discovered: driveCount ?? 0,
        last_synced_at: new Date().toISOString(),
        next_reconcile_at: new Date(Date.now() + 2 * 60 * 1000).toISOString(),
        last_error: remainingHint,
        syncing_at: null,
        ...watchUpdates,
      })
      .eq("event_id", eventId);

    return summary;
  } catch (err) {
    const isAuth = err instanceof DriveAuthError;
    const isRateLimit = err instanceof DriveRateLimitError;
    const message = err instanceof Error ? err.message : "Drive synchronization failed";
    const retryDelayMs = isRateLimit ? (err.retryAfterMs ?? backoffMs(3)) : null;
    await service
      .from("drive_connections")
      .update({
        status: isAuth ? "expired" : isRateLimit ? "connected" : "error",
        last_error: message.slice(0, 240),
        syncing_at: null,
        ...(retryDelayMs
          ? { next_reconcile_at: new Date(Date.now() + retryDelayMs).toISOString() }
          : {}),
      })
      .eq("event_id", eventId);
    summary.status = isAuth ? "expired" : isRateLimit ? "rate_limited" : "error";
    throw err;
  }
}

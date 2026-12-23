import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getServerEnv } from "@/lib/env";

let client: S3Client | null = null;

function getR2Client(): S3Client {
  if (client) return client;
  const env = getServerEnv();
  if (!env.r2Endpoint || !env.r2AccessKeyId || !env.r2SecretAccessKey) {
    throw new Error("Cloudflare R2 credentials are missing from environment");
  }
  client = new S3Client({
    region: "auto",
    endpoint: env.r2Endpoint,
    credentials: {
      accessKeyId: env.r2AccessKeyId,
      secretAccessKey: env.r2SecretAccessKey,
    },
  });
  return client;
}

export async function createPresignedPutUrl(
  key: string,
  contentType: string,
  expiresIn = 600,
  contentLength?: number,
): Promise<string> {
  const env = getServerEnv();
  const cmd = new PutObjectCommand({
    Bucket: env.r2Bucket,
    Key: key,
    ContentType: contentType,
    ...(contentLength && contentLength > 0 ? { ContentLength: contentLength } : {}),
  });
  return getSignedUrl(getR2Client(), cmd, { expiresIn });
}

// Signing is not free: measured at ~0.8 ms per URL, a gallery page signs 48 of
// them and a selfie search up to 200, which is 40-160 ms of CPU per response.
// The same object is requested over and over (every guest page load re-signs the
// same 24 thumbnails), so URLs are reused for most of their lifetime.
type CachedPresignedUrl = { url: string; expiresAt: number };
const presignedGetCache = new Map<string, CachedPresignedUrl>();
const PRESIGN_CACHE_MAX = 5000;

export async function createPresignedGetUrl(
  key: string,
  options?: { expiresIn?: number; downloadFilename?: string },
): Promise<string> {
  const expiresIn = options?.expiresIn ?? 600;
  const cacheKey = `${key}|${expiresIn}|${options?.downloadFilename ?? ""}`;
  const now = Date.now();

  const hit = presignedGetCache.get(cacheKey);
  if (hit && hit.expiresAt > now) return hit.url;

  const env = getServerEnv();
  const cmd = new GetObjectCommand({
    Bucket: env.r2Bucket,
    Key: key,
    ...(options?.downloadFilename
      ? {
          ResponseContentDisposition: `attachment; filename="${options.downloadFilename.replace(/["\\\r\n]/g, "_")}"`,
        }
      : {}),
  });
  const url = await getSignedUrl(getR2Client(), cmd, { expiresIn });

  // Keep a two-minute margin so a URL handed to a browser is never already stale.
  const ttlMs = Math.max(30_000, (expiresIn - 120) * 1000);
  if (presignedGetCache.size >= PRESIGN_CACHE_MAX) {
    for (const [k, v] of presignedGetCache) {
      if (v.expiresAt <= now) presignedGetCache.delete(k);
    }
    if (presignedGetCache.size >= PRESIGN_CACHE_MAX) {
      const oldest = presignedGetCache.keys().next();
      if (!oldest.done) presignedGetCache.delete(oldest.value);
    }
  }
  presignedGetCache.set(cacheKey, { url, expiresAt: now + ttlMs });
  return url;
}

export async function putR2Object(
  key: string,
  body: Buffer | Uint8Array,
  contentType: string,
  cacheControl = "private, max-age=300",
): Promise<void> {
  const env = getServerEnv();
  await getR2Client().send(
    new PutObjectCommand({
      Bucket: env.r2Bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: cacheControl,
    }),
  );
}

export async function getR2ObjectBuffer(key: string): Promise<Buffer> {
  const env = getServerEnv();
  const res = await getR2Client().send(
    new GetObjectCommand({
      Bucket: env.r2Bucket,
      Key: key,
    }),
  );
  if (!res.Body) throw new Error(`Empty object body for key: ${key}`);
  const bytes = await res.Body.transformToByteArray();
  return Buffer.from(bytes);
}

export async function deleteR2Objects(keys: (string | null | undefined)[]): Promise<void> {
  const valid = keys.filter((k): k is string => Boolean(k));
  if (valid.length === 0) return;
  const env = getServerEnv();
  await getR2Client().send(
    new DeleteObjectsCommand({
      Bucket: env.r2Bucket,
      Delete: {
        Objects: valid.map((Key) => ({ Key })),
        Quiet: true,
      },
    }),
  );
}

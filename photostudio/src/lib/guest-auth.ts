import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { generateOpaqueToken, sha256Hex } from "@/lib/security";
import { cached, invalidateCacheKey } from "@/lib/guest-cache";

export interface GuestEventRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  event_date: string;
  studio_name: string;
  cover_key: string | null;
  status: string;
  access_mode: "unlisted" | "private_code";
  access_version: number;
  allow_browse: boolean;
  allow_face_search: boolean;
  allow_downloads: boolean;
  watermark_previews: boolean;
  watermark_downloads: boolean;
  page_config?: Record<string, unknown> | null;
  expires_at: string | null;
}

// Keep event metadata TTL short (5s) so unpublishing or rotating access codes
// propagates quickly across multiple Vercel serverless instances.
const EVENT_CACHE_TTL_MS = 5_000;
const COUNT_CACHE_TTL_MS = 60_000;

export async function getGuestEventBySlug(slug: string): Promise<GuestEventRow | null> {
  // The event row changes rarely (status, access mode, feature flags) but is read
  // on every guest request. 30s of staleness is the trade for one less round trip;
  // studio writes invalidate this process immediately.
  return cached(`event:${slug}`, EVENT_CACHE_TTL_MS, async () => {
    const service = createServiceSupabase();
    const baseCols =
      "id, slug, title, description, event_date, studio_name, cover_key, status, access_mode, access_version, allow_browse, allow_face_search, allow_downloads, watermark_previews, watermark_downloads, expires_at";
    const { data, error } = await service
      .from("events")
      .select(`${baseCols}, page_config`)
      .eq("slug", slug)
      .maybeSingle();

    if (error && error.message?.includes("page_config")) {
      const { data: fallback } = await service
        .from("events")
        .select(baseCols)
        .eq("slug", slug)
        .maybeSingle();
      return (fallback as GuestEventRow) ?? null;
    }

    return (data as GuestEventRow) ?? null;
  });
}

/**
 * Photo counts used to tell a guest whether indexing is still running.
 * Two exact counts per selfie search is a full scan of the event's photos on
 * every search, so they are cached per event for a minute instead.
 */
export async function getEventIndexCounts(
  event: GuestEventRow,
): Promise<{ totalVisible: number; searchableCount: number }> {
  return cached(`counts:${event.slug}`, COUNT_CACHE_TTL_MS, async () => {
    const service = createServiceSupabase();
    const [{ count: totalVisible }, { count: searchableCount }] = await Promise.all([
      service
        .from("photos")
        .select("id", { count: "exact", head: true })
        .eq("event_id", event.id)
        .in("status", ["visible", "indexing", "searchable"]),
      service
        .from("photos")
        .select("id", { count: "exact", head: true })
        .eq("event_id", event.id)
        .eq("status", "searchable"),
    ]);
    return { totalVisible: totalVisible ?? 0, searchableCount: searchableCount ?? 0 };
  });
}

export function isEventAccessible(event: GuestEventRow): { ok: boolean; reason?: string } {
  if (event.status !== "published") {
    return { ok: false, reason: "This event gallery is currently unavailable." };
  }
  if (event.expires_at && new Date(event.expires_at).getTime() < Date.now()) {
    return { ok: false, reason: "This event gallery has expired." };
  }
  return { ok: true };
}

export async function hasGuestSession(event: GuestEventRow): Promise<boolean> {
  if (event.access_mode === "unlisted") return true;
  const cookieStore = await cookies();
  const token = cookieStore.get(`ef_ev_${event.slug}`)?.value;
  if (!token) return false;

  const tokenHash = sha256Hex(token);
  const cacheKey = `session:${event.id}:${tokenHash}:${event.access_version}`;

  // One row lookup per guest per minute instead of one per request. Only valid
  // sessions are cached: an invalid token is cheap to reject and re-checking it
  // keeps revocation immediate.
  const ok = await cached(cacheKey, 60_000, async () => {
    const service = createServiceSupabase();
    const { data } = await service
      .from("event_access_sessions")
      .select("id, access_version, expires_at")
      .eq("event_id", event.id)
      .eq("session_token_hash", tokenHash)
      .maybeSingle();

    if (!data) return false;
    if (data.access_version !== event.access_version) return false;
    if (new Date(data.expires_at).getTime() < Date.now()) return false;
    return true;
  });

  if (!ok) invalidateCacheKey(cacheKey);
  return ok;
}

export async function getOrCreateAnalyticsSession(response?: NextResponse): Promise<{
  sessionId: string;
  source: "qr" | "direct_link";
}> {
  const cookieStore = await cookies();
  let sessionId = cookieStore.get("ef_sid")?.value;
  const srcCookie = cookieStore.get("ef_src")?.value;
  const source: "qr" | "direct_link" = srcCookie === "qr" ? "qr" : "direct_link";

  if (!sessionId) {
    sessionId = generateOpaqueToken(12);
    if (response) {
      response.cookies.set("ef_sid", sessionId, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 30,
        path: "/",
      });
    }
  }

  return { sessionId, source };
}

export type AnalyticsEventInput = {
  eventId: string;
  sessionId: string;
  eventType:
    | "qr_visit"
    | "page_view"
    | "gallery_open"
    | "photo_view"
    | "download_request"
    | "download_complete"
    | "selfie_attempt"
    | "selfie_complete"
    | "selfie_zero_match";
  source: "qr" | "direct_link" | "unknown";
  photoId?: string;
  dedupeKey?: string;
};

/**
 * Write several analytics rows in one request. A selfie search used to make two
 * separate inserts (attempt, then complete/zero-match); they are one round trip
 * now. Rows with a dedupe key are upserted, the rest are plain inserts.
 */
export async function logAnalyticsEvents(events: AnalyticsEventInput[]): Promise<void> {
  if (events.length === 0) return;
  const service = createServiceSupabase();
  const rows = events.map((e) => ({
    event_id: e.eventId,
    session_id: e.sessionId,
    event_type: e.eventType,
    source_attribution: e.source,
    photo_id: e.photoId ?? null,
    dedupe_key: e.dedupeKey ?? null,
  }));

  try {
    if (rows.some((r) => r.dedupe_key)) {
      await service
        .from("analytics_events")
        .upsert(rows, { onConflict: "dedupe_key", ignoreDuplicates: true });
    } else {
      await service.from("analytics_events").insert(rows);
    }
  } catch {
    // Non-blocking analytics logging
  }
}

export async function logAnalyticsEvent(params: AnalyticsEventInput): Promise<void> {
  await logAnalyticsEvents([params]);
}

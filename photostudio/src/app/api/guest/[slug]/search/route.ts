import { NextResponse } from "next/server";
import { getServerEnv, isR2Configured } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";

import { createPresignedGetUrl } from "@/lib/r2";
import { resolvePreviewKeys } from "@/lib/watermark-policy";
import {
  getEventIndexCounts,
  getGuestEventBySlug,
  getOrCreateAnalyticsSession,
  hasGuestSession,
  isEventAccessible,
  logAnalyticsEvents,
} from "@/lib/guest-auth";

const EMBEDDING_MODEL_VERSION = "arcface-mbf-w600k-v1";
const EMBEDDING_DIM = 512;
const SEARCH_RATE_LIMIT_MAX = 15;
const SEARCH_RATE_WINDOW_MS = 60_000;
const searchBuckets = new Map<string, { count: number; resetAt: number }>();

function checkSearchRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = searchBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    if (searchBuckets.size > 5000) searchBuckets.clear();
    searchBuckets.set(key, { count: 1, resetAt: now + SEARCH_RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= SEARCH_RATE_LIMIT_MAX) return false;
  entry.count += 1;
  return true;
}

/**
 * Selfie search.
 *
 * The selfie never reaches this route: the guest page runs SCRFD + ArcFace in
 * the browser (see lib/face-embed-client.ts) and posts only the resulting
 * 512-d vector. Nothing here decodes an image, so there is no worker, no
 * Python and no GPU in the request path.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const event = await getGuestEventBySlug(slug);
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
  if (!isEventAccessible(event).ok) {
    return NextResponse.json({ error: "Event unavailable" }, { status: 403 });
  }
  if (!(await hasGuestSession(event))) {
    return NextResponse.json({ error: "Access code required" }, { status: 401 });
  }
  if (!event.allow_face_search) {
    return NextResponse.json({ error: "Selfie search is disabled for this event" }, { status: 403 });
  }

  const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkSearchRateLimit(`${event.id}:${clientIp}`)) {
    return NextResponse.json(
      { error: "Too many searches right now. Please wait a minute and try again." },
      { status: 429 },
    );
  }

  const body = (await request.json().catch(() => null)) as
    | { consent?: boolean; embedding?: unknown; model_version?: string }
    | null;

  if (!body || body.consent !== true) {
    return NextResponse.json(
      { error: "Explicit consent is required before running a temporary selfie search." },
      { status: 400 },
    );
  }

  const embedding = body.embedding;
  if (!Array.isArray(embedding) || embedding.length !== EMBEDDING_DIM) {
    return NextResponse.json(
      { status: "invalid_selfie", message: "Could not read a face from that selfie. Please try again.", matches: [] },
      { status: 400 },
    );
  }

  // Reject anything that is not a usable unit vector: a malformed or truncated
  // embedding would silently match nothing (or everything).
  let norm = 0;
  for (const value of embedding) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return NextResponse.json(
        { status: "invalid_selfie", message: "Could not read a face from that selfie. Please try again.", matches: [] },
        { status: 400 },
      );
    }
    norm += value * value;
  }
  norm = Math.sqrt(norm);
  if (Math.abs(norm - 1) > 0.05) {
    return NextResponse.json(
      { status: "invalid_selfie", message: "Could not read a face from that selfie. Please try again.", matches: [] },
      { status: 400 },
    );
  }

  // Only one embedding space may be searched: vectors from different models are
  // not comparable, so a stale model_version is refused rather than mis-scored.
  const modelVersion = body.model_version ?? EMBEDDING_MODEL_VERSION;
  if (modelVersion !== EMBEDDING_MODEL_VERSION) {
    return NextResponse.json(
      {
        status: "client_outdated",
        message: "This page is out of date. Please reload and try the selfie search again.",
        matches: [],
      },
      { status: 409 },
    );
  }

  const env = getServerEnv();
  const service = createServiceSupabase();

  // Indexing state for the guest message. Cached per event (60s): two exact
  // counts on every search was a full scan of the event's photos each time.
  const { totalVisible, searchableCount } = await getEventIndexCounts(event);

  // Read live-tunable threshold from platform_settings, falling back to env default
  let activeThreshold = env.faceMatchThreshold;
  try {
    const { data: ps } = await service
      .from("platform_settings")
      .select("face_match_threshold")
      .eq("id", 1)
      .maybeSingle();
    if (typeof ps?.face_match_threshold === "number") {
      activeThreshold = ps.face_match_threshold;
    }
  } catch {
    // Fallback to env default if migration 0003 hasn't been run yet
  }

  // Strictly event-scoped pgvector cosine similarity search — query vector is NOT persisted
  const vectorLiteral = `[${embedding.map((v) => Number(v).toFixed(6)).join(",")}]`;
  const { data: matchRows, error: rpcErr } = await service.rpc("match_event_faces", {
    p_event_id: event.id,
    p_query: vectorLiteral,
    p_threshold: activeThreshold,
    p_limit: 100,
    p_model_version: modelVersion,
  });

  if (rpcErr) {
    return NextResponse.json({ error: rpcErr.message }, { status: 500 });
  }

  const matchedIds = (matchRows ?? []).map((r: { photo_id: string }) => r.photo_id);
  const simMap = new Map<string, number>(
    (matchRows ?? []).map((r: { photo_id: string; similarity: number }) => [r.photo_id, r.similarity]),
  );

  let matches: {
    id: string;
    width: number | null;
    height: number | null;
    thumb_url: string | null;
    preview_url: string | null;
    similarity: number;
  }[] = [];

  if (matchedIds.length > 0) {
    const { data: photos } = await service
      .from("photos")
      .select("id, width, height, thumb_320_key, thumb_640_key, thumb_1280_key, watermark_key")
      .eq("event_id", event.id)
      .in("id", matchedIds)
      .in("status", ["visible", "indexing", "searchable"]);

    const r2Ready = isR2Configured();
    matches = await Promise.all(
      (photos ?? []).map(async (p) => {
        const keys = resolvePreviewKeys(p, {
          watermark_previews: event.watermark_previews,
          watermark_downloads: event.watermark_downloads,
        });
        return {
          id: p.id,
          width: p.width,
          height: p.height,
          thumb_url: r2Ready && keys.thumbKey ? await createPresignedGetUrl(keys.thumbKey, { expiresIn: 600 }) : null,
          preview_url: r2Ready && keys.previewKey ? await createPresignedGetUrl(keys.previewKey, { expiresIn: 600 }) : null,
          similarity: Math.round((simMap.get(p.id) ?? 0) * 100),
        };
      }),
    );
    matches.sort((a, b) => b.similarity - a.similarity);
  }

  const stillIndexing = (totalVisible ?? 0) > (searchableCount ?? 0);
  const message =
    matches.length > 0
      ? `Found ${matches.length} likely matching photo(s) from this event.${stillIndexing ? " More photos are still being indexed—check back soon." : ""} Matches are automated and may be incomplete.`
      : stillIndexing
        ? "No matches yet—some photos are still being indexed. Please retry shortly."
        : "No confident matches found in this event. Try a clearer, well-lit selfie.";

  const response = NextResponse.json({
    status: "ok",
    matches,
    still_indexing: stillIndexing,
    indexed_count: searchableCount ?? 0,
    total_count: totalVisible ?? 0,
    message,
  });

  const { sessionId, source } = await getOrCreateAnalyticsSession(response);
  // One insert for both rows instead of two round trips.
  await logAnalyticsEvents([
    { eventId: event.id, sessionId, eventType: "selfie_attempt", source },
    {
      eventId: event.id,
      sessionId,
      eventType: matches.length > 0 ? "selfie_complete" : "selfie_zero_match",
      source,
    },
  ]);

  return response;
}

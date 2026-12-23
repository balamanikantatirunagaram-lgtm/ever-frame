import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { createPresignedGetUrl } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";
import { resolvePreviewKeys } from "@/lib/watermark-policy";
import { formatGuestCursor, parseGuestCursor } from "@/lib/guest-limits";
import {
  getGuestEventBySlug,
  getOrCreateAnalyticsSession,
  hasGuestSession,
  isEventAccessible,
  logAnalyticsEvent,
} from "@/lib/guest-auth";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const event = await getGuestEventBySlug(slug);
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  const available = isEventAccessible(event);
  if (!available.ok) return NextResponse.json({ error: available.reason }, { status: 403 });

  if (!(await hasGuestSession(event))) {
    return NextResponse.json({ error: "Access code required" }, { status: 401 });
  }
  if (!event.allow_browse) {
    return NextResponse.json({ error: "Full gallery browsing is disabled for this event" }, { status: 403 });
  }

  const url = new URL(request.url);
  const cursor = url.searchParams.get("cursor");
  const limit = Math.min(48, Math.max(1, Number(url.searchParams.get("limit")) || 24));

  const service = createServiceSupabase();
  let query = service
    .from("photos")
    .select(
      "id, width, height, thumb_320_key, thumb_640_key, thumb_1280_key, watermark_key, created_at",
    )
    .eq("event_id", event.id)
    .in("status", ["visible", "indexing", "searchable"])
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);

  const parsedCursor = parseGuestCursor(cursor);
  if (parsedCursor) {
    query = parsedCursor.id
      ? query.or(
          `created_at.lt.${parsedCursor.createdAt},and(created_at.eq.${parsedCursor.createdAt},id.lt.${parsedCursor.id})`,
        )
      : query.lt("created_at", parsedCursor.createdAt);
  }

  const { data: rows, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const hasMore = (rows ?? []).length > limit;
  const pageRows = (rows ?? []).slice(0, limit);
  const r2Ready = isR2Configured();

  const photos = await Promise.all(
    pageRows.map(async (p) => {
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
        watermark_pending: keys.watermarkPending,
        created_at: p.created_at,
      };
    }),
  );

  const response = NextResponse.json({
    photos,
    next_cursor:
      hasMore && pageRows.length > 0
        ? formatGuestCursor(pageRows[pageRows.length - 1].created_at, pageRows[pageRows.length - 1].id)
        : null,
  });

  if (!cursor) {
    const { sessionId, source } = await getOrCreateAnalyticsSession(response);
    await logAnalyticsEvent({
      eventId: event.id,
      sessionId,
      eventType: "gallery_open",
      source,
      dedupeKey: `gal:${event.id}:${sessionId}:${Math.floor(Date.now() / (1000 * 60 * 10))}`,
    });
  }

  return response;
}

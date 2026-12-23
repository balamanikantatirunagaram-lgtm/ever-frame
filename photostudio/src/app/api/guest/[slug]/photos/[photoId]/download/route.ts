import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { createPresignedGetUrl } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";
import { resolveDownloadTarget } from "@/lib/watermark-policy";
import {
  getGuestEventBySlug,
  getOrCreateAnalyticsSession,
  hasGuestSession,
  isEventAccessible,
  logAnalyticsEvent,
} from "@/lib/guest-auth";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ slug: string; photoId: string }> },
) {
  const { slug, photoId } = await params;
  const event = await getGuestEventBySlug(slug);
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  const available = isEventAccessible(event);
  if (!available.ok) return NextResponse.json({ error: available.reason }, { status: 403 });

  if (!(await hasGuestSession(event))) {
    return NextResponse.json({ error: "Access code required" }, { status: 401 });
  }
  if (!event.allow_downloads) {
    return NextResponse.json({ error: "Downloads are disabled for this event" }, { status: 403 });
  }
  if (!isR2Configured()) {
    return NextResponse.json({ error: "Storage unavailable" }, { status: 503 });
  }

  const service = createServiceSupabase();
  const { data: photo } = await service
    .from("photos")
    .select("id, original_filename, original_key, thumb_1280_key, watermark_key, status")
    .eq("id", photoId)
    .eq("event_id", event.id)
    .in("status", ["visible", "indexing", "searchable"])
    .maybeSingle();

  if (!photo) return NextResponse.json({ error: "Photo not found" }, { status: 404 });

  const target = resolveDownloadTarget(photo, {
    watermark_previews: event.watermark_previews,
    watermark_downloads: event.watermark_downloads,
  });

  if (target.blocked || !target.key) {
    return NextResponse.json(
      {
        error: target.pending
          ? "This photo's watermark is still being prepared. Try again in a minute."
          : "This photo has no downloadable file yet.",
        watermark_pending: target.pending,
      },
      {
        status: target.pending ? 409 : 404,
        headers: target.pending ? { "Retry-After": "30" } : undefined,
      },
    );
  }

  const downloadUrl = await createPresignedGetUrl(target.key, {
    expiresIn: 180,
    downloadFilename: target.filename ?? photo.original_filename,
  });

  const response = NextResponse.json({ download_url: downloadUrl });
  const { sessionId, source } = await getOrCreateAnalyticsSession(response);
  await logAnalyticsEvent({
    eventId: event.id,
    sessionId,
    eventType: "download_request",
    source,
    photoId: photo.id,
  });

  return response;
}

import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";
import { removePhotoCompletely } from "@/lib/photo-removal";

export const maxDuration = 60;

const EVENTS_PER_PASS = 3;
const PHOTOS_PER_EVENT = 200;

export async function POST(request: Request) {
  const env = getServerEnv();
  const authHeader = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${env.driveWebhookSecret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (!env.driveWebhookSecret || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const service = createServiceSupabase();
  const now = new Date().toISOString();

  const { data: expired } = await service
    .from("events")
    .select("id, title")
    .in("status", ["published", "unpublished", "archived"])
    .not("expires_at", "is", null)
    .lt("expires_at", now)
    .order("expires_at", { ascending: true })
    .limit(EVENTS_PER_PASS);

  const results: Record<string, unknown>[] = [];

  for (const event of expired ?? []) {
    const { data: photos } = await service
      .from("photos")
      .select("id")
      .eq("event_id", event.id)
      .neq("status", "removed")
      .limit(PHOTOS_PER_EVENT);

    let removed = 0;
    for (const photo of photos ?? []) {
      const result = await removePhotoCompletely(service, photo.id).catch(() => ({
        removed: false,
      }));
      if (result.removed) removed += 1;
    }

    const { count: remaining } = await service
      .from("photos")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id)
      .neq("status", "removed");

    if ((remaining ?? 0) === 0) {
      await service.from("ingest_jobs").upsert(
        {
          event_id: event.id,
          job_type: "purge",
          source: "system",
          idempotency_key: `purge:event:${event.id}`,
          state: "completed",
          attempts: 1,
          payload: { event_title: event.title, expired: true },
        },
        { onConflict: "idempotency_key" },
      );
    }

    results.push({ event_id: event.id, removed, remaining: remaining ?? 0 });
  }

  return NextResponse.json({ events: results.length, results });
}

import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Fast webhook receiver: marks the event's Drive connection due for the
 * reconcile pass instead of running a full sync inline inside Google's timeout.
 */
export async function POST(request: Request) {
  const env = getServerEnv();
  const channelId = request.headers.get("x-goog-channel-id") ?? "";
  const channelToken = request.headers.get("x-goog-channel-token") ?? "";
  const resourceState = request.headers.get("x-goog-resource-state") ?? "";

  if (!channelId || !env.driveWebhookSecret || !safeEqual(channelToken, env.driveWebhookSecret)) {
    return NextResponse.json({ error: "Unauthorized webhook" }, { status: 401 });
  }

  if (resourceState === "sync") {
    return NextResponse.json({ ok: true, state: "sync" });
  }

  const service = createServiceSupabase();
  const { data: conn } = await service
    .from("drive_connections")
    .select("event_id, status")
    .eq("watch_channel_id", channelId)
    .maybeSingle();

  if (!conn) {
    return NextResponse.json({ ok: true, ignored: true });
  }
  if (conn.status === "paused" || conn.status === "disconnected") {
    return NextResponse.json({ ok: true, status: conn.status });
  }

  const { error } = await service
    .from("drive_connections")
    .update({ next_reconcile_at: new Date().toISOString() })
    .eq("event_id", conn.event_id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, queued: true, event_id: conn.event_id });
}

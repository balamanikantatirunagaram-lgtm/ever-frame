import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";
import { SyncAlreadyRunningError, ensureDriveWatch, syncEventDrive } from "@/lib/drive";

const STALE_SYNC_MS = 15 * 60 * 1000;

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
  const now = new Date();
  const { data: due } = await service
    .from("drive_connections")
    .select("event_id, status, last_synced_at")
    .in("status", ["connected", "error"])
    .not("encrypted_refresh_token", "is", null)
    .lte("next_reconcile_at", now.toISOString())
    .order("next_reconcile_at", { ascending: true })
    .limit(10);

  const results: Record<string, unknown>[] = [];

  for (const row of due ?? []) {
    let watch: { renewed: boolean; expiresAt?: string; reason?: string } = { renewed: false };
    try {
      watch = await ensureDriveWatch(row.event_id);
    } catch (err) {
      watch = { renewed: false, reason: err instanceof Error ? err.message : "watch error" };
    }

    try {
      const summary = await syncEventDrive(row.event_id, "delta");
      results.push({ event_id: row.event_id, ok: true, watch, summary });
    } catch (err) {
      if (err instanceof SyncAlreadyRunningError) {
        results.push({ event_id: row.event_id, ok: true, skipped: "already_running", watch });
        continue;
      }
      results.push({
        event_id: row.event_id,
        ok: false,
        watch,
        error: err instanceof Error ? err.message : "sync error",
      });
    }
  }

  const staleBefore = new Date(Date.now() - STALE_SYNC_MS).toISOString();
  const { data: stale } = await service
    .from("drive_connections")
    .select("event_id")
    .eq("status", "connected")
    .not("encrypted_refresh_token", "is", null)
    .lt("last_synced_at", staleBefore)
    .limit(20);

  for (const row of stale ?? []) {
    await service
      .from("drive_connections")
      .update({
        status: "error",
        last_error: `No successful sync in over ${Math.round(STALE_SYNC_MS / 60000)} minutes. Check the folder and the connection.`,
      })
      .eq("event_id", row.event_id);
  }

  return NextResponse.json({
    processed: results.length,
    stale_marked: (stale ?? []).length,
    results,
  });
}

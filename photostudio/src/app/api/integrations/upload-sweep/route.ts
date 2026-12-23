import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";
import { deleteR2Objects } from "@/lib/r2";
import { STALE_UPLOAD_MS } from "@/lib/upload-policy";

export const maxDuration = 60;

const ROWS_PER_PASS = 50;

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
  const cutoff = new Date(Date.now() - STALE_UPLOAD_MS).toISOString();

  const { data: stale } = await service
    .from("photos")
    .select("id, original_key, status, created_at")
    .in("status", ["pending", "importing"])
    .lt("created_at", cutoff)
    .order("created_at", { ascending: true })
    .limit(ROWS_PER_PASS);

  let swept = 0;
  for (const photo of stale ?? []) {
    if (photo.original_key) {
      await deleteR2Objects([photo.original_key]).catch(() => undefined);
    }
    const { error } = await service
      .from("photos")
      .update({
        status: "failed",
        error_message: "Upload never completed. The row was cleaned up automatically after an hour.",
      })
      .eq("id", photo.id)
      .in("status", ["pending", "importing"]);

    if (!error) swept += 1;
  }

  return NextResponse.json({ swept, scanned: (stale ?? []).length });
}

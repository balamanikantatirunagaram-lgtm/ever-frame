import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { createPresignedPutUrl } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";
import { sanitizeFilename } from "@/lib/security";

const initSchema = z.object({
  filename: z.string().min(1).max(200),
  content_type: z.enum(["image/jpeg", "image/png", "image/webp"]),
  file_size_bytes: z.number().int().min(1).max(25 * 1024 * 1024),
  content_hash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Cloudflare R2 storage is not configured on the server" },
      { status: 503 },
    );
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = initSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid upload request", details: parsed.error.flatten() }, { status: 400 });
  }

  const input = parsed.data;
  const service = createServiceSupabase();

  const { data: event } = await service
    .from("events")
    .select("id, owner_id")
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  // Deduplicate by SHA-256 within event
  if (input.content_hash) {
    const { data: duplicate } = await service
      .from("photos")
      .select("id, original_filename, status")
      .eq("event_id", id)
      .eq("content_hash", input.content_hash)
      .neq("status", "removed")
      .maybeSingle();

    if (duplicate) {
      return NextResponse.json({
        duplicate: true,
        photo_id: duplicate.id,
        message: `Duplicate of "${duplicate.original_filename}" already in this event`,
      });
    }
  }

  // Storage quota check. The running total is kept on profiles by the photos
  // trigger (migration 0007); this used to select file_size_bytes for every
  // photo the photographer owns on every single upload.
  const usedBytes = Number(auth.profile.storage_used_bytes ?? 0);
  if (usedBytes + input.file_size_bytes > auth.profile.storage_quota_bytes) {
    return NextResponse.json(
      { error: "Storage quota exceeded. Remove unused photos or contact admin." },
      { status: 403 },
    );
  }

  const photoId = crypto.randomUUID();
  const safeName = sanitizeFilename(input.filename);
  const originalKey = `events/${id}/originals/${photoId}-${safeName}`;

  const { error: insertErr } = await service.from("photos").insert({
    id: photoId,
    event_id: id,
    owner_id: auth.profile.id,
    source: "direct",
    content_hash: input.content_hash ?? null,
    original_filename: input.filename.slice(0, 200),
    mime_type: input.content_type,
    file_size_bytes: input.file_size_bytes,
    original_key: originalKey,
    status: "pending",
  });

  if (insertErr) {
    return NextResponse.json({ error: insertErr.message }, { status: 500 });
  }

  const uploadUrl = await createPresignedPutUrl(
    originalKey,
    input.content_type,
    600,
    input.file_size_bytes,
  );

  return NextResponse.json({
    duplicate: false,
    photo_id: photoId,
    upload_url: uploadUrl,
    original_key: originalKey,
  });
}

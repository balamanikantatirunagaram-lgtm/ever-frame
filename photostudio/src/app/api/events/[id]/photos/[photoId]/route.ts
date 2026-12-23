import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { removePhotoCompletely } from "@/lib/photo-removal";

const patchPhotoSchema = z.object({
  is_cover: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; photoId: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id, photoId } = await params;

  const body = await request.json().catch(() => null);
  const parsed = patchPhotoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update" }, { status: 400 });
  }

  const service = createServiceSupabase();
  const { data: photo } = await service
    .from("photos")
    .select("*")
    .eq("id", photoId)
    .eq("event_id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();

  if (!photo) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  if (parsed.data.is_cover) {
    await service.from("photos").update({ is_cover: false }).eq("event_id", id);
    await service.from("photos").update({ is_cover: true }).eq("id", photoId);
    await service
      .from("events")
      .update({ cover_key: photo.thumb_1280_key || photo.thumb_640_key || photo.original_key })
      .eq("id", id)
      .eq("owner_id", auth.profile.id);
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; photoId: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id, photoId } = await params;

  const service = createServiceSupabase();
  const { data: photo } = await service
    .from("photos")
    .select("*")
    .eq("id", photoId)
    .eq("event_id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();

  if (!photo) {
    return NextResponse.json({ error: "Photo not found" }, { status: 404 });
  }

  const result = await removePhotoCompletely(service, photoId);
  return NextResponse.json({ deleted: result.removed });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { removePhotoCompletely } from "@/lib/photo-removal";

const patchSchema = z.object({
  status: z.enum(["resolved", "dismissed"]),
  remove_photo: z.boolean().optional().default(false),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; reportId: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id, reportId } = await params;

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const service = createServiceSupabase();
  const { data: event } = await service
    .from("events")
    .select("id")
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .maybeSingle();

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const { data: report } = await service
    .from("photo_removal_requests")
    .select("*")
    .eq("id", reportId)
    .eq("event_id", id)
    .maybeSingle();

  if (!report) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  if (parsed.data.status === "resolved" && parsed.data.remove_photo) {
    await removePhotoCompletely(service, report.photo_id);
  }

  await service
    .from("photo_removal_requests")
    .update({ status: parsed.data.status, resolved_at: new Date().toISOString() })
    .eq("id", reportId)
    .eq("event_id", id);

  return NextResponse.json({ ok: true });
}

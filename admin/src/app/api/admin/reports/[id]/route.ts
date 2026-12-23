import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi, writeAuditLog } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { removePhotoCompletely } from "@/lib/photo-removal";

const schema = z.object({
  status: z.enum(["resolved", "dismissed"]),
  remove_photo: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const service = createServiceSupabase();
  const { data: report } = await service
    .from("photo_removal_requests")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!report) return NextResponse.json({ error: "Report not found" }, { status: 404 });

  if (parsed.data.remove_photo && parsed.data.status === "resolved") {
    await removePhotoCompletely(service, report.photo_id);
  }

  await service
    .from("photo_removal_requests")
    .update({ status: parsed.data.status, resolved_at: new Date().toISOString() })
    .eq("id", id);

  await writeAuditLog({
    admin: auth.admin,
    action: "report.moderated",
    targetType: "photo_removal_request",
    targetId: id,
    reason: parsed.data.remove_photo ? "Resolved and photo hidden" : `Marked ${parsed.data.status}`,
  });

  return NextResponse.json({ ok: true });
}

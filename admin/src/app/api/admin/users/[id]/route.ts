import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi, writeAuditLog } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getServerEnv } from "@/lib/env";

const patchUserSchema = z.object({
  status: z.enum(["active", "pending", "suspended"]).optional(),
  event_quota: z.number().int().min(0).max(10000).optional(),
  storage_quota_bytes: z.number().int().min(0).optional(),
  suspend_hide_events: z.boolean().optional(),
  send_password_reset: z.boolean().optional(),
  reason: z.string().trim().max(300).optional().default(""),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", details: parsed.error.flatten() }, { status: 400 });
  }

  const service = createServiceSupabase();
  const { data: target } = await service.from("profiles").select("*").eq("id", id).maybeSingle();
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (parsed.data.send_password_reset) {
    const { error: resetErr } = await service.auth.resetPasswordForEmail(target.email, {
      redirectTo: `${getServerEnv().publicEventBaseUrl}/auth/callback?next=/reset-password`,
    });
    await writeAuditLog({
      admin: auth.admin,
      action: "user.password_reset_initiated",
      targetType: "profile",
      targetId: id,
      reason: parsed.data.reason || "Admin-initiated recovery",
      outcome: resetErr ? "failed" : "success",
    });
    if (resetErr) return NextResponse.json({ error: resetErr.message }, { status: 500 });
    return NextResponse.json({ reset_sent: true });
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.status !== undefined) updates.status = parsed.data.status;
  if (parsed.data.event_quota !== undefined) updates.event_quota = parsed.data.event_quota;
  if (parsed.data.storage_quota_bytes !== undefined) {
    updates.storage_quota_bytes = parsed.data.storage_quota_bytes;
  }

  const { data: updated, error } = await service
    .from("profiles")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (parsed.data.status === "suspended" && parsed.data.suspend_hide_events) {
    await service
      .from("events")
      .update({ status: "unpublished" })
      .eq("owner_id", id)
      .eq("status", "published");
  }

  await writeAuditLog({
    admin: auth.admin,
    action: "user.updated",
    targetType: "profile",
    targetId: id,
    reason: parsed.data.reason || `Updated fields: ${Object.keys(updates).join(", ")}`,
    metadata: updates,
  });

  return NextResponse.json({ user: updated });
}

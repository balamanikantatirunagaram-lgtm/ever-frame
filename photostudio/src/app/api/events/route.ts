import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { generateOpaqueToken, hashAccessCode } from "@/lib/security";
import { getStudioEventsList } from "@/lib/studio-data";

const createEventSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional().default(""),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timezone: z.string().trim().min(1).max(60).optional().default("UTC"),
  studio_name: z.string().trim().max(120).optional(),
  access_mode: z.enum(["unlisted", "private_code"]).default("private_code"),
  access_code: z.string().trim().min(6).max(32).optional(),
  allow_browse: z.boolean().default(false),
  allow_face_search: z.boolean().default(false),
  allow_downloads: z.boolean().default(true),
  watermark_previews: z.boolean().default(false),
  watermark_downloads: z.boolean().default(false),
  media_source: z.enum(["direct", "drive", "both"]).default("direct"),
  retention_days: z.number().int().min(1).max(3650).default(90),
  publish: z.boolean().default(false),
});

export async function GET() {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const service = createServiceSupabase();

  const events = await getStudioEventsList(auth.profile.id);
  return NextResponse.json({ events });
}

export async function POST(request: Request) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json().catch(() => null);
  const parsed = createEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid event details", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const input = parsed.data;
  if (input.access_mode === "private_code" && !input.access_code) {
    return NextResponse.json(
      { error: "An access code (4–32 chars) is required for private events" },
      { status: 400 },
    );
  }

  const service = createServiceSupabase();

  // Enforce photographer event quota
  const { count: currentCount } = await service
    .from("events")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", auth.profile.id)
    .neq("status", "archived");

  if ((currentCount ?? 0) >= auth.profile.event_quota) {
    return NextResponse.json(
      { error: `Event quota reached (${auth.profile.event_quota}). Archive an old event or contact admin.` },
      { status: 403 },
    );
  }

  const slug = generateOpaqueToken(8);
  const qrToken = generateOpaqueToken(10);
  const expiresAt = new Date(
    Date.now() + input.retention_days * 24 * 60 * 60 * 1000,
  ).toISOString();

  const { data: event, error } = await service
    .from("events")
    .insert({
      owner_id: auth.profile.id,
      slug,
      qr_token: qrToken,
      title: input.title,
      description: input.description,
      event_date: input.event_date,
      timezone: input.timezone,
      studio_name: input.studio_name || auth.profile.studio_name || auth.profile.display_name,
      status: input.publish ? "published" : "draft",
      published_at: input.publish ? new Date().toISOString() : null,
      access_mode: input.access_mode,
      access_code_hash: input.access_mode === "private_code" && input.access_code
        ? hashAccessCode(input.access_code)
        : null,
      allow_browse: input.allow_browse,
      allow_face_search: input.allow_face_search,
      allow_downloads: input.allow_downloads,
      watermark_previews: input.watermark_previews,
      watermark_downloads: input.watermark_downloads,
      media_source: input.media_source,
      retention_days: input.retention_days,
      expires_at: expiresAt,
    })
    .select("*")
    .single();

  if (error || !event) {
    return NextResponse.json({ error: error?.message ?? "Failed to create event" }, { status: 500 });
  }

  // Never return access_code_hash to client
  const { access_code_hash, ...safeEvent } = event;
  return NextResponse.json(
    { event: { ...safeEvent, has_access_code: Boolean(access_code_hash) } },
    { status: 201 },
  );
}

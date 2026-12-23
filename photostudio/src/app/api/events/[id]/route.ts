import { NextResponse, after } from "next/server";
import { z } from "zod";
import { requireStudioApi } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { hashAccessCode } from "@/lib/security";
import { deleteR2Objects } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";
import { invalidateGuestEvent } from "@/lib/guest-cache";
import { drainWatermarkJobs, enqueueWatermarkRerender } from "@/lib/watermark";

const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().or(z.literal(""));

const pageConfigSchema = z
  .object({
    theme: z.enum(["classic", "editorial", "midnight", "sunset", "custom"]).optional(),
    layout: z.enum(["centered", "hero_banner", "editorial_split"]).optional(),
    font_style: z.enum(["sans", "serif"]).optional(),
    bg_color: hexColorSchema,
    card_color: hexColorSchema,
    accent_color: hexColorSchema,
    text_color: hexColorSchema,
    tagline: z.string().trim().max(120).optional(),
    location: z.string().trim().max(160).optional(),
    welcome_note: z.string().trim().max(1200).optional(),
    cta_face_label: z.string().trim().max(48).optional(),
    cta_browse_label: z.string().trim().max(48).optional(),
    featured_photo_ids: z.array(z.string().uuid()).max(6).optional(),
    custom_html_enabled: z.boolean().optional(),
    custom_html: z.string().max(15000).optional(),
    custom_css: z.string().max(8000).optional(),
    hide_everframe_badge: z.boolean().optional(),
  })
  .optional();

const patchEventSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  timezone: z.string().trim().min(1).max(60).optional(),
  studio_name: z.string().trim().max(120).optional(),
  status: z.enum(["draft", "published", "unpublished", "archived"]).optional(),
  access_mode: z.enum(["unlisted", "private_code"]).optional(),
  access_code: z.string().trim().min(6).max(32).optional(),
  allow_browse: z.boolean().optional(),
  allow_face_search: z.boolean().optional(),
  allow_downloads: z.boolean().optional(),
  watermark_previews: z.boolean().optional(),
  watermark_downloads: z.boolean().optional(),
  media_source: z.enum(["direct", "drive", "both"]).optional(),
  retention_days: z.number().int().min(1).max(3650).optional(),
  page_config: pageConfigSchema,
});

async function getOwnedEvent(eventId: string, ownerId: string) {
  const service = createServiceSupabase();
  const { data } = await service
    .from("events")
    .select("*")
    .eq("id", eventId)
    .eq("owner_id", ownerId)
    .maybeSingle();
  return data;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const event = await getOwnedEvent(id, auth.profile.id);
  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const service = createServiceSupabase();
  const { data: driveConnection } = await service
    .from("drive_connections")
    .select(
      "id, event_id, folder_url, folder_id, include_nested_folders, status, file_count_discovered, last_synced_at, next_reconcile_at, last_error",
    )
    .eq("event_id", id)
    .maybeSingle();

  const { access_code_hash, ...safeEvent } = event;
  return NextResponse.json({
    event: { ...safeEvent, has_access_code: Boolean(access_code_hash) },
    drive_connection: driveConnection ?? null,
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const existing = await getOwnedEvent(id, auth.profile.id);
  if (!existing) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = patchEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload", details: parsed.error.flatten() }, { status: 400 });
  }

  const input = parsed.data;
  const updates: Record<string, unknown> = {};

  if (input.title !== undefined) updates.title = input.title;
  if (input.description !== undefined) updates.description = input.description;
  if (input.event_date !== undefined) updates.event_date = input.event_date;
  if (input.timezone !== undefined) updates.timezone = input.timezone;
  if (input.studio_name !== undefined) updates.studio_name = input.studio_name;
  if (input.allow_browse !== undefined) updates.allow_browse = input.allow_browse;
  if (input.allow_face_search !== undefined) updates.allow_face_search = input.allow_face_search;
  if (input.allow_downloads !== undefined) updates.allow_downloads = input.allow_downloads;
  if (input.watermark_previews !== undefined) updates.watermark_previews = input.watermark_previews;
  if (input.watermark_downloads !== undefined) updates.watermark_downloads = input.watermark_downloads;
  if (input.media_source !== undefined) updates.media_source = input.media_source;
  if (input.page_config !== undefined) updates.page_config = input.page_config;

  if (input.retention_days !== undefined) {
    updates.retention_days = input.retention_days;
    const baseMs = new Date(existing.created_at).getTime();
    updates.expires_at = new Date(baseMs + input.retention_days * 24 * 60 * 60 * 1000).toISOString();
  }

  if (input.status !== undefined) {
    updates.status = input.status;
    if (input.status === "published" && !existing.published_at) {
      updates.published_at = new Date().toISOString();
    }
    if (input.status === "unpublished" || input.status === "archived") {
      updates.access_version = existing.access_version + 1;
    }
  }

  if (input.access_mode !== undefined) {
    updates.access_mode = input.access_mode;
    if (input.access_mode === "private_code" && !input.access_code && !existing.access_code_hash) {
      return NextResponse.json(
        { error: "Provide an access code when enabling private code mode" },
        { status: 400 },
      );
    }
    updates.access_version = existing.access_version + 1;
  }

  if (input.access_code) {
    updates.access_code_hash = hashAccessCode(input.access_code);
    updates.access_version = existing.access_version + 1;
  }

  const service = createServiceSupabase();
  const { data: updated, error } = await service
    .from("events")
    .update(updates)
    .eq("id", id)
    .eq("owner_id", auth.profile.id)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? "Failed to update event" }, { status: 500 });
  }

  // Guests read the event row through a 30s cache; drop it so status, access
  // code and feature-flag changes are visible immediately.
  invalidateGuestEvent(updated.slug);

  const turnedOnWatermarks =
    (!existing.watermark_previews && updated.watermark_previews) ||
    (!existing.watermark_downloads && updated.watermark_downloads);
  if (turnedOnWatermarks) {
    after(async () => {
      try {
        const queued = await enqueueWatermarkRerender(service, id);
        if (queued > 0) {
          await drainWatermarkJobs(service, id);
        }
      } catch {
        // Leave queued for manual / scheduled drain
      }
    });
  }

  const { access_code_hash, ...safeEvent } = updated;
  return NextResponse.json({ event: { ...safeEvent, has_access_code: Boolean(access_code_hash) } });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireStudioApi();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await params;

  const existing = await getOwnedEvent(id, auth.profile.id);
  if (!existing) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const service = createServiceSupabase();
  const { data: photos } = await service
    .from("photos")
    .select("original_key, thumb_320_key, thumb_640_key, thumb_1280_key, watermark_key")
    .eq("event_id", id);

  if (isR2Configured() && photos && photos.length > 0) {
    const keys = photos.flatMap((p) => [
      p.original_key,
      p.thumb_320_key,
      p.thumb_640_key,
      p.thumb_1280_key,
      p.watermark_key,
    ]);
    // Batch delete up to 900 keys at a time
    for (let i = 0; i < keys.length; i += 900) {
      await deleteR2Objects(keys.slice(i, i + 900)).catch(() => undefined);
    }
  }

  const { error } = await service
    .from("events")
    .delete()
    .eq("id", id)
    .eq("owner_id", auth.profile.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  invalidateGuestEvent(existing.slug);

  return NextResponse.json({ deleted: true });
}

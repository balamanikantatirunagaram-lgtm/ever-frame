import { notFound } from "next/navigation";
import { GuestEventClient } from "@/components/GuestEventClient";
import {
  getGuestEventBySlug,
  hasGuestSession,
  isEventAccessible,
} from "@/lib/guest-auth";
import { createPresignedGetUrl } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";
import { createServiceSupabase } from "@/lib/supabase/server";
import { normalizePageConfig } from "@/lib/page-config";

// Dynamic at request time because access checks depend on the guest session
// cookie and instant revocation/unpublish status. Never cache private access decisions.

export default async function GuestEventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await getGuestEventBySlug(slug);

  if (!event) {
    notFound();
  }

  const available = isEventAccessible(event);
  if (!available.ok) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f1e8] px-6 text-center">
        <div className="max-w-sm rounded-3xl border border-[#d7d2c4] bg-[#fbf9f3] p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#5d6058]">
            {event.studio_name || "Everframe"}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{event.title}</h1>
          <p className="mt-3 text-sm text-[#5d6058]">{available.reason}</p>
        </div>
      </div>
    );
  }

  const unlocked = await hasGuestSession(event);
  const pageConfig = normalizePageConfig(event.page_config);
  const r2Ready = isR2Configured();

  // Only sign the event cover image once the guest session is unlocked so private
  // PIN-locked events never leak their cover photo before authentication.
  const coverUrl =
    r2Ready && unlocked && event.cover_key
      ? await createPresignedGetUrl(event.cover_key, { expiresIn: 600 }).catch(() => null)
      : null;

  // Only sign featured landing photos when the gallery is unlocked and browsing
  // is allowed (prevents leaking private photos before PIN entry or browse opt-in).
  let featuredPhotos: { id: string; thumb_url: string }[] = [];
  const featuredIds = pageConfig.featured_photo_ids ?? [];
  if (r2Ready && unlocked && event.allow_browse && featuredIds.length > 0) {
    const service = createServiceSupabase();
    const { data: rows } = await service
      .from("photos")
      .select("id, thumb_640_key, thumb_320_key, original_key")
      .eq("event_id", event.id)
      .in("id", featuredIds)
      .in("status", ["visible", "indexing", "searchable"]);

    if (rows && rows.length > 0) {
      const byId = new Map(rows.map((r) => [r.id, r]));
      const ordered = featuredIds
        .map((fid) => byId.get(fid))
        .filter((r): r is NonNullable<typeof r> => Boolean(r));

      const signed = await Promise.all(
        ordered.map(async (r) => {
          const key = r.thumb_640_key || r.thumb_320_key || r.original_key;
          const url = key
            ? await createPresignedGetUrl(key, { expiresIn: 600 }).catch(() => null)
            : null;
          return url ? { id: r.id, thumb_url: url } : null;
        }),
      );
      featuredPhotos = signed.filter((x): x is { id: string; thumb_url: string } => Boolean(x));
    }
  }

  return (
    <GuestEventClient
      event={{
        id: event.id,
        slug: event.slug,
        title: event.title,
        description: event.description,
        event_date: event.event_date,
        studio_name: event.studio_name,
        access_mode: event.access_mode,
        allow_browse: event.allow_browse,
        allow_face_search: event.allow_face_search,
        allow_downloads: event.allow_downloads,
        watermark_previews: event.watermark_previews,
        cover_url: coverUrl,
        page_config: pageConfig,
        featured_photos: featuredPhotos,
      }}
      initiallyUnlocked={unlocked}
    />
  );
}

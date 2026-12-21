import { createServiceSupabase } from "@/lib/supabase/server";
import { createPresignedGetUrl } from "@/lib/r2";
import { isR2Configured } from "@/lib/env";

export interface StudioEventListItem {
  id: string;
  slug: string;
  qr_token: string;
  title: string;
  event_date: string;
  status: string;
  access_mode: string;
  allow_browse: boolean;
  allow_face_search: boolean;
  photo_count: number;
  visit_count: number;
}

export interface StudioAnalyticsRow {
  event_id: string;
  title: string;
  event_date: string;
  status: string;
  qr_visits: number;
  downloads: number;
  selfie_searches: number;
  unique_sessions: number;
}

export interface StudioAnalyticsSummary {
  totals: {
    qr_visits: number;
    unique_sessions: number;
    selfie_searches: number;
    downloads: number;
  };
  events: StudioAnalyticsRow[];
}

export interface EventAnalyticsSummary {
  qr_visits: number;
  estimated_unique_sessions: number;
  page_views: number;
  gallery_opens: number;
  photo_views: number;
  download_requests: number;
  download_completes: number;
  selfie_attempts: number;
  selfie_completes: number;
  selfie_zero_matches: number;
}

export interface StudioPhotoItem {
  id: string;
  source: "direct" | "drive";
  original_filename: string;
  file_size_bytes: number;
  width: number | null;
  height: number | null;
  status: string;
  error_message: string | null;
  face_count?: number;
  is_cover: boolean;
  thumb_url: string | null;
  preview_url?: string | null;
  created_at: string;
}

/**
 * Loads the photographer's events list using SQL aggregate counts (never pulls
 * every photo or analytics row into Node). Falls back cleanly to per-event
 * `count: "exact", head: true` queries if migration 0012 isn't applied yet.
 */
export async function getStudioEventsList(ownerId: string): Promise<StudioEventListItem[]> {
  const service = createServiceSupabase();

  const [{ data: events }, countsResult] = await Promise.all([
    service
      .from("events")
      .select(
        "id, slug, qr_token, title, event_date, status, access_mode, allow_browse, allow_face_search",
      )
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false }),
    service.rpc("get_studio_event_counts", { p_owner_id: ownerId }),
  ]);

  const list = events ?? [];
  if (list.length === 0) return [];

  const photoCounts: Record<string, number> = {};
  const visitCounts: Record<string, number> = {};

  if (!countsResult.error && Array.isArray(countsResult.data)) {
    for (const row of countsResult.data as {
      event_id: string;
      photo_count: number | string;
      visit_count: number | string;
    }[]) {
      photoCounts[row.event_id] = Number(row.photo_count ?? 0);
      visitCounts[row.event_id] = Number(row.visit_count ?? 0);
    }
  } else {
    // Zero-row fallback using head:true exact counts in Postgres
    await Promise.all(
      list.map(async (e) => {
        const [{ count: pCount }, { count: vCount }] = await Promise.all([
          service
            .from("photos")
            .select("id", { count: "exact", head: true })
            .eq("event_id", e.id)
            .neq("status", "removed"),
          service
            .from("analytics_events")
            .select("id", { count: "exact", head: true })
            .eq("event_id", e.id)
            .in("event_type", ["qr_visit", "page_view"]),
        ]);
        photoCounts[e.id] = pCount ?? 0;
        visitCounts[e.id] = vCount ?? 0;
      }),
    );
  }

  return list.map((e) => ({
    ...e,
    photo_count: photoCounts[e.id] ?? 0,
    visit_count: visitCounts[e.id] ?? 0,
  }));
}

/**
 * Loads aggregate analytics for all of a photographer's events directly from
 * Postgres. Never pulls 20,000 rows into JavaScript.
 */
export async function getStudioAnalyticsSummary(ownerId: string): Promise<StudioAnalyticsSummary> {
  const service = createServiceSupabase();

  const rpc = await service.rpc("get_studio_analytics_summary", { p_owner_id: ownerId });
  if (!rpc.error && Array.isArray(rpc.data)) {
    const rows = rpc.data as {
      event_id: string;
      title: string;
      event_date: string;
      status: string;
      qr_visits: number | string;
      downloads: number | string;
      selfie_searches: number | string;
      unique_sessions: number | string;
      total_unique_sessions: number | string;
    }[];

    const events = rows.map((r) => ({
      event_id: r.event_id,
      title: r.title,
      event_date: r.event_date,
      status: r.status,
      qr_visits: Number(r.qr_visits ?? 0),
      downloads: Number(r.downloads ?? 0),
      selfie_searches: Number(r.selfie_searches ?? 0),
      unique_sessions: Number(r.unique_sessions ?? 0),
    }));

    return {
      totals: {
        qr_visits: events.reduce((s, r) => s + r.qr_visits, 0),
        unique_sessions: Number(rows[0]?.total_unique_sessions ?? 0),
        selfie_searches: events.reduce((s, r) => s + r.selfie_searches, 0),
        downloads: events.reduce((s, r) => s + r.downloads, 0),
      },
      events,
    };
  }

  // Zero-row fallback using head:true exact counts per event & type
  const { data: events } = await service
    .from("events")
    .select("id, title, event_date, status")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false });

  const list = events ?? [];
  const rows: StudioAnalyticsRow[] = await Promise.all(
    list.map(async (ev) => {
      const [{ count: qr }, { count: dl }, { count: sf }] = await Promise.all([
        service
          .from("analytics_events")
          .select("id", { count: "exact", head: true })
          .eq("event_id", ev.id)
          .eq("event_type", "qr_visit"),
        service
          .from("analytics_events")
          .select("id", { count: "exact", head: true })
          .eq("event_id", ev.id)
          .eq("event_type", "download_request"),
        service
          .from("analytics_events")
          .select("id", { count: "exact", head: true })
          .eq("event_id", ev.id)
          .eq("event_type", "selfie_attempt"),
      ]);
      return {
        event_id: ev.id,
        title: ev.title,
        event_date: ev.event_date,
        status: ev.status,
        qr_visits: qr ?? 0,
        downloads: dl ?? 0,
        selfie_searches: sf ?? 0,
        unique_sessions: qr ?? 0,
      };
    }),
  );

  return {
    totals: {
      qr_visits: rows.reduce((s, r) => s + r.qr_visits, 0),
      unique_sessions: rows.reduce((s, r) => s + r.unique_sessions, 0),
      selfie_searches: rows.reduce((s, r) => s + r.selfie_searches, 0),
      downloads: rows.reduce((s, r) => s + r.downloads, 0),
    },
    events: rows,
  };
}

/**
 * Loads exact analytics counts for a single event in one SQL RPC round trip
 * (falls back to head:true exact counts per type).
 */
export async function getEventAnalyticsSummary(eventId: string): Promise<EventAnalyticsSummary> {
  const service = createServiceSupabase();

  const rpc = await service.rpc("get_event_analytics_summary", { p_event_id: eventId });
  if (!rpc.error && rpc.data && typeof rpc.data === "object") {
    const d = rpc.data as Record<string, number | string>;
    return {
      qr_visits: Number(d.qr_visits ?? 0),
      estimated_unique_sessions: Number(d.estimated_unique_sessions ?? 0),
      page_views: Number(d.page_views ?? 0),
      gallery_opens: Number(d.gallery_opens ?? 0),
      photo_views: Number(d.photo_views ?? 0),
      download_requests: Number(d.download_requests ?? 0),
      download_completes: Number(d.download_completes ?? 0),
      selfie_attempts: Number(d.selfie_attempts ?? 0),
      selfie_completes: Number(d.selfie_completes ?? 0),
      selfie_zero_matches: Number(d.selfie_zero_matches ?? 0),
    };
  }

  const types = [
    "qr_visit",
    "page_view",
    "gallery_open",
    "photo_view",
    "download_request",
    "download_complete",
    "selfie_attempt",
    "selfie_complete",
    "selfie_zero_match",
  ] as const;

  const results = await Promise.all(
    types.map((t) =>
      service
        .from("analytics_events")
        .select("id", { count: "exact", head: true })
        .eq("event_id", eventId)
        .eq("event_type", t),
    ),
  );
  const c = Object.fromEntries(types.map((t, i) => [t, results[i].count ?? 0]));

  return {
    qr_visits: c.qr_visit,
    estimated_unique_sessions: c.qr_visit + c.page_view,
    page_views: c.page_view,
    gallery_opens: c.gallery_open,
    photo_views: c.photo_view,
    download_requests: c.download_request,
    download_completes: c.download_complete,
    selfie_attempts: c.selfie_attempt,
    selfie_completes: c.selfie_complete,
    selfie_zero_matches: c.selfie_zero_match,
  };
}

/**
 * Fetches an event's photos with short-lived signed R2 URLs so EventDetailPage
 * can fold them into the initial SSR render instead of fetching post-hydration.
 */
export async function getEventPhotos(
  eventId: string,
  options?: { status?: string | null; source?: string | null; limit?: number },
): Promise<StudioPhotoItem[]> {
  const service = createServiceSupabase();
  let query = service
    .from("photos")
    .select(
      "id, source, original_filename, file_size_bytes, width, height, status, error_message, face_count, is_cover, original_key, thumb_320_key, thumb_640_key, thumb_1280_key, created_at",
    )
    .eq("event_id", eventId)
    .neq("status", "removed")
    .order("created_at", { ascending: false })
    .limit(options?.limit ?? 200);

  if (options?.status && options.status !== "all") {
    query = query.eq("status", options.status);
  }
  if (options?.source && options.source !== "all") {
    query = query.eq("source", options.source);
  }

  const { data: photos, error } = await query;
  if (error || !photos) return [];

  const r2Ready = isR2Configured();
  return Promise.all(
    photos.map(async (p) => {
      const thumbKey = p.thumb_640_key || p.thumb_320_key || p.original_key;
      const previewKey = p.thumb_1280_key || p.original_key;
      const [thumb_url, preview_url] = r2Ready
        ? await Promise.all([
            thumbKey ? createPresignedGetUrl(thumbKey, { expiresIn: 900 }).catch(() => null) : null,
            previewKey
              ? createPresignedGetUrl(previewKey, { expiresIn: 900 }).catch(() => null)
              : null,
          ])
        : [null, null];

      return {
        id: p.id,
        source: p.source as "direct" | "drive",
        original_filename: p.original_filename,
        file_size_bytes: p.file_size_bytes,
        width: p.width,
        height: p.height,
        status: p.status,
        error_message: p.error_message,
        face_count: p.face_count,
        is_cover: p.is_cover,
        thumb_url,
        preview_url,
        created_at: p.created_at,
      };
    }),
  );
}

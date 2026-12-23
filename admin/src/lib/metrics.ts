import { createServiceSupabase } from "@/lib/supabase/server";

type ServiceClient = ReturnType<typeof createServiceSupabase>;

export interface EventMetricRow {
  event_id: string;
  photo_count: number;
  storage_bytes: number;
  visits: number;
  qr_visits: number;
  selfie_searches: number;
  downloads: number;
  unique_guests: number;
}

export interface OwnerMetricRow {
  owner_id: string;
  event_count: number;
  published_events: number;
  photo_count: number;
  storage_bytes: number;
  visits: number;
  selfie_searches: number;
  downloads: number;
  unique_guests: number;
}

export interface PlatformTotalsRow {
  total_photographers: number;
  active_photographers: number;
  pending_photographers: number;
  total_events: number;
  live_events: number;
  archived_events: number;
  total_photos: number;
  storage_used_bytes: number;
  failed_jobs: number;
  queued_jobs: number;
  visits: number;
  qr_visits: number;
  selfie_searches: number;
  downloads: number;
  unique_guests: number;
}

export async function getEventMetricsMap(
  service: ServiceClient,
  eventIds: string[],
): Promise<Map<string, EventMetricRow> | null> {
  if (eventIds.length === 0) return new Map();
  const { data, error } = await service.rpc("event_metrics", { p_event_ids: eventIds });
  if (error || !Array.isArray(data)) return null;
  const map = new Map<string, EventMetricRow>();
  for (const r of data as Record<string, unknown>[]) {
    map.set(String(r.event_id), {
      event_id: String(r.event_id),
      photo_count: Number(r.photo_count ?? 0),
      storage_bytes: Number(r.storage_bytes ?? 0),
      visits: Number(r.visits ?? 0),
      qr_visits: Number(r.qr_visits ?? 0),
      selfie_searches: Number(r.selfie_searches ?? 0),
      downloads: Number(r.downloads ?? 0),
      unique_guests: Number(r.unique_guests ?? 0),
    });
  }
  return map;
}

export async function getOwnerMetricsMap(
  service: ServiceClient,
  ownerIds: string[],
): Promise<Map<string, OwnerMetricRow> | null> {
  if (ownerIds.length === 0) return new Map();
  const { data, error } = await service.rpc("owner_metrics", { p_owner_ids: ownerIds });
  if (error || !Array.isArray(data)) return null;
  const map = new Map<string, OwnerMetricRow>();
  for (const r of data as Record<string, unknown>[]) {
    map.set(String(r.owner_id), {
      owner_id: String(r.owner_id),
      event_count: Number(r.event_count ?? 0),
      published_events: Number(r.published_events ?? 0),
      photo_count: Number(r.photo_count ?? 0),
      storage_bytes: Number(r.storage_bytes ?? 0),
      visits: Number(r.visits ?? 0),
      selfie_searches: Number(r.selfie_searches ?? 0),
      downloads: Number(r.downloads ?? 0),
      unique_guests: Number(r.unique_guests ?? 0),
    });
  }
  return map;
}

export async function getPlatformTotals(
  service: ServiceClient,
): Promise<PlatformTotalsRow | null> {
  const { data, error } = await service.rpc("platform_totals");
  if (error || !Array.isArray(data) || data.length === 0) return null;
  const r = data[0] as Record<string, unknown>;
  return {
    total_photographers: Number(r.total_photographers ?? 0),
    active_photographers: Number(r.active_photographers ?? 0),
    pending_photographers: Number(r.pending_photographers ?? 0),
    total_events: Number(r.total_events ?? 0),
    live_events: Number(r.live_events ?? 0),
    archived_events: Number(r.archived_events ?? 0),
    total_photos: Number(r.total_photos ?? 0),
    storage_used_bytes: Number(r.storage_used_bytes ?? 0),
    failed_jobs: Number(r.failed_jobs ?? 0),
    queued_jobs: Number(r.queued_jobs ?? 0),
    visits: Number(r.visits ?? 0),
    qr_visits: Number(r.qr_visits ?? 0),
    selfie_searches: Number(r.selfie_searches ?? 0),
    downloads: Number(r.downloads ?? 0),
    unique_guests: Number(r.unique_guests ?? 0),
  };
}

import { formatBytes, requireAdminPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getOwnerMetricsMap } from "@/lib/metrics";
import { PhotographersClient } from "@/components/PhotographersClient";

export const dynamic = "force-dynamic";

export default async function PhotographersPage() {
  await requireAdminPage();
  const service = createServiceSupabase();

  const { data: profiles } = await service
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });

  const ownerIds = (profiles ?? []).map((u) => u.id);
  const rpcMap = await getOwnerMetricsMap(service, ownerIds);

  if (rpcMap) {
    const rows = (profiles ?? []).map((u) => {
      const m = rpcMap.get(u.id);
      const usedBytes = m?.storage_bytes ?? Number(u.storage_used_bytes ?? 0);
      const quotaBytes = Number(u.storage_quota_bytes ?? 10737418240);
      return {
        ...u,
        event_count: m?.event_count ?? 0,
        photo_count: m?.photo_count ?? 0,
        storage_used_bytes: usedBytes,
        storage_quota_bytes: quotaBytes,
        storage_used_label: formatBytes(usedBytes),
        storage_quota_label: formatBytes(quotaBytes),
        visits: m?.visits ?? 0,
        selfie_searches: m?.selfie_searches ?? 0,
        downloads: m?.downloads ?? 0,
      };
    });
    return <PhotographersClient initialUsers={rows} />;
  }

  const [{ data: events }, { data: photos }, { data: analytics }] = await Promise.all([
    service.from("events").select("id, owner_id"),
    service.from("photos").select("owner_id, file_size_bytes").neq("status", "removed"),
    service.from("analytics_events").select("event_id, event_type, session_id").limit(50000),
  ]);

  const eventOwnerMap = new Map<string, string>();
  const eventCounts: Record<string, number> = {};
  for (const e of events ?? []) {
    eventOwnerMap.set(e.id, e.owner_id);
    eventCounts[e.owner_id] = (eventCounts[e.owner_id] ?? 0) + 1;
  }

  const storageByOwner: Record<string, number> = {};
  const photoCountByOwner: Record<string, number> = {};
  for (const p of photos ?? []) {
    storageByOwner[p.owner_id] = (storageByOwner[p.owner_id] ?? 0) + Number(p.file_size_bytes ?? 0);
    photoCountByOwner[p.owner_id] = (photoCountByOwner[p.owner_id] ?? 0) + 1;
  }

  const visitsByOwner: Record<string, number> = {};
  const searchesByOwner: Record<string, number> = {};
  const downloadsByOwner: Record<string, number> = {};
  for (const a of analytics ?? []) {
    const ownerId = eventOwnerMap.get(a.event_id);
    if (!ownerId) continue;
    if (a.event_type === "qr_visit" || a.event_type === "page_view") {
      visitsByOwner[ownerId] = (visitsByOwner[ownerId] ?? 0) + 1;
    } else if (a.event_type === "selfie_attempt") {
      searchesByOwner[ownerId] = (searchesByOwner[ownerId] ?? 0) + 1;
    } else if (a.event_type === "download_request") {
      downloadsByOwner[ownerId] = (downloadsByOwner[ownerId] ?? 0) + 1;
    }
  }

  const rows = (profiles ?? []).map((u) => {
    const usedBytes = storageByOwner[u.id] ?? 0;
    const quotaBytes = Number(u.storage_quota_bytes ?? 10737418240);
    return {
      ...u,
      event_count: eventCounts[u.id] ?? 0,
      photo_count: photoCountByOwner[u.id] ?? 0,
      storage_used_bytes: usedBytes,
      storage_quota_bytes: quotaBytes,
      storage_used_label: formatBytes(usedBytes),
      storage_quota_label: formatBytes(quotaBytes),
      visits: visitsByOwner[u.id] ?? 0,
      selfie_searches: searchesByOwner[u.id] ?? 0,
      downloads: downloadsByOwner[u.id] ?? 0,
    };
  });

  return <PhotographersClient initialUsers={rows} />;
}

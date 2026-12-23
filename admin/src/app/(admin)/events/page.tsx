import { formatBytes, requireAdminPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getServerEnv } from "@/lib/env";
import { getEventMetricsMap } from "@/lib/metrics";
import { AdminEventsClient } from "@/components/AdminEventsClient";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ owner?: string }>;
}) {
  await requireAdminPage();
  const params = await searchParams;
  const service = createServiceSupabase();
  const env = getServerEnv();

  const [{ data: events }, { data: profiles }] = await Promise.all([
    service.from("events").select("*").order("created_at", { ascending: false }),
    service.from("profiles").select("id, email, studio_name, display_name"),
  ]);

  const ownerMap = new Map(
    (profiles ?? []).map((p) => [
      p.id,
      { email: p.email, name: p.studio_name || p.display_name || p.email },
    ]),
  );

  const eventIds = (events ?? []).map((e) => e.id);
  const rpcMap = await getEventMetricsMap(service, eventIds);

  if (rpcMap) {
    const rows = (events ?? []).map((e) => {
      const owner = ownerMap.get(e.owner_id);
      const m = rpcMap.get(e.id);
      const storageBytes = m?.storage_bytes ?? 0;
      return {
        id: e.id,
        title: e.title,
        slug: e.slug,
        event_date: e.event_date,
        created_at: e.created_at,
        status: e.status,
        access_mode: e.access_mode,
        allow_browse: e.allow_browse,
        allow_face_search: e.allow_face_search,
        owner_email: owner?.email ?? "unknown",
        owner_name: owner?.name ?? "Unknown",
        photo_count: m?.photo_count ?? 0,
        storage_bytes: storageBytes,
        storage_label: formatBytes(storageBytes),
        visits: m?.visits ?? 0,
        qr_visits: m?.qr_visits ?? 0,
        unique_guests: m?.unique_guests ?? 0,
        selfie_searches: m?.selfie_searches ?? 0,
        downloads: m?.downloads ?? 0,
      };
    });

    return (
      <AdminEventsClient
        initialEvents={rows}
        eventBaseUrl={env.publicEventBaseUrl}
        initialSearch={params.owner ?? ""}
      />
    );
  }

  const [{ data: photos }, { data: analytics }] = await Promise.all([
    service.from("photos").select("event_id, file_size_bytes").neq("status", "removed"),
    service.from("analytics_events").select("event_id, event_type, session_id").limit(50000),
  ]);

  const photoCounts: Record<string, number> = {};
  const storageByEvent: Record<string, number> = {};
  for (const p of photos ?? []) {
    photoCounts[p.event_id] = (photoCounts[p.event_id] ?? 0) + 1;
    storageByEvent[p.event_id] = (storageByEvent[p.event_id] ?? 0) + Number(p.file_size_bytes ?? 0);
  }

  const visitsByEvent: Record<string, number> = {};
  const qrVisitsByEvent: Record<string, number> = {};
  const searchesByEvent: Record<string, number> = {};
  const downloadsByEvent: Record<string, number> = {};
  const uniqueSessionsByEvent: Record<string, Set<string>> = {};

  for (const a of analytics ?? []) {
    if (!uniqueSessionsByEvent[a.event_id]) {
      uniqueSessionsByEvent[a.event_id] = new Set();
    }
    if (a.session_id) uniqueSessionsByEvent[a.event_id].add(a.session_id);

    if (a.event_type === "qr_visit") {
      qrVisitsByEvent[a.event_id] = (qrVisitsByEvent[a.event_id] ?? 0) + 1;
      visitsByEvent[a.event_id] = (visitsByEvent[a.event_id] ?? 0) + 1;
    } else if (a.event_type === "page_view") {
      visitsByEvent[a.event_id] = (visitsByEvent[a.event_id] ?? 0) + 1;
    } else if (a.event_type === "selfie_attempt") {
      searchesByEvent[a.event_id] = (searchesByEvent[a.event_id] ?? 0) + 1;
    } else if (a.event_type === "download_request") {
      downloadsByEvent[a.event_id] = (downloadsByEvent[a.event_id] ?? 0) + 1;
    }
  }

  const rows = (events ?? []).map((e) => {
    const owner = ownerMap.get(e.owner_id);
    const storageBytes = storageByEvent[e.id] ?? 0;
    return {
      id: e.id,
      title: e.title,
      slug: e.slug,
      event_date: e.event_date,
      created_at: e.created_at,
      status: e.status,
      access_mode: e.access_mode,
      allow_browse: e.allow_browse,
      allow_face_search: e.allow_face_search,
      owner_email: owner?.email ?? "unknown",
      owner_name: owner?.name ?? "Unknown",
      photo_count: photoCounts[e.id] ?? 0,
      storage_bytes: storageBytes,
      storage_label: formatBytes(storageBytes),
      visits: visitsByEvent[e.id] ?? 0,
      qr_visits: qrVisitsByEvent[e.id] ?? 0,
      unique_guests: uniqueSessionsByEvent[e.id]?.size ?? 0,
      selfie_searches: searchesByEvent[e.id] ?? 0,
      downloads: downloadsByEvent[e.id] ?? 0,
    };
  });

  return (
    <AdminEventsClient
      initialEvents={rows}
      eventBaseUrl={env.publicEventBaseUrl}
      initialSearch={params.owner ?? ""}
    />
  );
}

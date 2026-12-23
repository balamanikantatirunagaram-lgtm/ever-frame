import { NextResponse } from "next/server";
import { createServiceSupabase } from "@/lib/supabase/server";
import { requireAdminApi } from "@/lib/auth";
import { getPlatformTotals } from "@/lib/metrics";

export async function GET() {
  const auth = await requireAdminApi();
  if (auth.errorResponse) return auth.errorResponse;
  const service = createServiceSupabase();

  const [totalsRpc, { count: openReports }] = await Promise.all([
    getPlatformTotals(service),
    service.from("photo_removal_requests").select("id", { count: "exact", head: true }).eq("status", "open"),
  ]);

  if (totalsRpc) {
    return NextResponse.json({
      total_photographers: totalsRpc.total_photographers,
      active_photographers: totalsRpc.active_photographers,
      pending_photographers: totalsRpc.pending_photographers,
      total_events: totalsRpc.total_events,
      live_events: totalsRpc.live_events,
      archived_events: totalsRpc.archived_events,
      total_photos: totalsRpc.total_photos,
      storage_used_bytes: totalsRpc.storage_used_bytes,
      failed_jobs: totalsRpc.failed_jobs,
      queued_jobs: totalsRpc.queued_jobs,
      qr_visits: totalsRpc.qr_visits,
      estimated_unique_guests: totalsRpc.unique_guests,
      selfie_searches: totalsRpc.selfie_searches,
      downloads: totalsRpc.downloads,
      open_reports: openReports ?? 0,
    });
  }

  const [
    { data: profiles },
    { data: events },
    { data: photos },
    { data: jobs },
    { data: analytics },
  ] = await Promise.all([
    service.from("profiles").select("id, role, status"),
    service.from("events").select("id, status"),
    service.from("photos").select("id, file_size_bytes, status").neq("status", "removed"),
    service.from("ingest_jobs").select("id, state"),
    service.from("analytics_events").select("event_type, session_id").limit(50000),
  ]);

  const storageBytes = (photos ?? []).reduce((s, p) => s + Number(p.file_size_bytes ?? 0), 0);
  const analyticsList = analytics ?? [];

  return NextResponse.json({
    total_photographers: (profiles ?? []).filter((p) => p.role === "photographer").length,
    active_photographers: (profiles ?? []).filter((p) => p.role === "photographer" && p.status === "active").length,
    pending_photographers: (profiles ?? []).filter((p) => p.status === "pending").length,
    total_events: (events ?? []).length,
    live_events: (events ?? []).filter((e) => e.status === "published").length,
    archived_events: (events ?? []).filter((e) => e.status === "archived").length,
    total_photos: (photos ?? []).length,
    storage_used_bytes: storageBytes,
    failed_jobs: (jobs ?? []).filter((j) => j.state === "failed" || j.state === "dead_letter").length,
    queued_jobs: (jobs ?? []).filter((j) => j.state === "queued" || j.state === "running").length,
    qr_visits: analyticsList.filter((a) => a.event_type === "qr_visit").length,
    estimated_unique_guests: new Set(analyticsList.map((a) => a.session_id)).size,
    selfie_searches: analyticsList.filter((a) => a.event_type === "selfie_attempt").length,
    downloads: analyticsList.filter((a) => a.event_type === "download_request").length,
    open_reports: openReports ?? 0,
  });
}

import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireStudioPage } from "@/lib/auth";
import { createServiceSupabase } from "@/lib/supabase/server";
import { getServerEnv, isDriveOAuthConfigured } from "@/lib/env";
import { getEventAnalyticsSummary, getEventPhotos } from "@/lib/studio-data";
import { EventWorkspaceClient } from "@/components/EventWorkspaceClient";
import { EventDetailSkeleton } from "@/components/StudioSkeletons";

async function EventDetailContent({ id }: { id: string }) {
  // Reuses layout's React cache() profile lookup — 0 extra auth/profile round trips.
  const profile = await requireStudioPage();
  const service = createServiceSupabase();
  const env = getServerEnv();

  // Fold event, drive connection, initial photos, and analytics into ONE parallel
  // server load so opening an event fires ZERO post-hydration authenticated fetches.
  const [{ data: event }, { data: driveConnection }, initialPhotos, initialAnalytics] =
    await Promise.all([
      service
        .from("events")
        .select("*")
        .eq("id", id)
        .eq("owner_id", profile.id)
        .maybeSingle(),
      service
        .from("drive_connections")
        .select(
          "folder_url, folder_id, include_nested_folders, status, file_count_discovered, last_synced_at, last_error",
        )
        .eq("event_id", id)
        .maybeSingle(),
      getEventPhotos(id),
      getEventAnalyticsSummary(id),
    ]);

  if (!event) notFound();

  const { access_code_hash, ...safeEvent } = event;

  return (
    <EventWorkspaceClient
      initialEvent={{ ...safeEvent, has_access_code: Boolean(access_code_hash) }}
      initialDrive={driveConnection ?? null}
      initialPhotos={initialPhotos}
      initialAnalytics={initialAnalytics}
      eventBaseUrl={env.publicEventBaseUrl}
      driveOAuthConfigured={isDriveOAuthConfigured()}
    />
  );
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <Suspense fallback={<EventDetailSkeleton />}>
      <EventDetailContent id={id} />
    </Suspense>
  );
}

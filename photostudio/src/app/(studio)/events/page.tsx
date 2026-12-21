import { Suspense } from "react";
import { requireStudioPage } from "@/lib/auth";
import { getServerEnv } from "@/lib/env";
import { getStudioEventsList } from "@/lib/studio-data";
import { EventsClient } from "@/components/EventsClient";
import { EventsPageSkeleton } from "@/components/StudioSkeletons";

async function EventsContent() {
  // Reuses layout's React cache() profile lookup — 0 extra auth/profile queries.
  const profile = await requireStudioPage();
  const env = getServerEnv();
  const enriched = await getStudioEventsList(profile.id);

  return <EventsClient initialEvents={enriched} eventBaseUrl={env.publicEventBaseUrl} />;
}

export default function EventsPage() {
  return (
    <Suspense fallback={<EventsPageSkeleton />}>
      <EventsContent />
    </Suspense>
  );
}

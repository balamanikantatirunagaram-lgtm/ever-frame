import { Suspense } from "react";
import Link from "next/link";
import { requireStudioPage } from "@/lib/auth";
import { getStudioAnalyticsSummary } from "@/lib/studio-data";
import { AnalyticsPageSkeleton } from "@/components/StudioSkeletons";

async function AnalyticsContent() {
  // Reuses layout's React cache() profile lookup — 0 extra auth/profile round trips.
  const profile = await requireStudioPage();
  const { totals, events } = await getStudioAnalyticsSummary(profile.id);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-4xl font-bold tracking-tight text-[#1a1d1b]">Analytics</h1>
        <p className="mt-1 text-sm text-[#5d6058]">
          Aggregate anonymous metrics across all of your events.
        </p>
      </div>

      {/* Unified divided KPI strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-[#d7d2c4] overflow-hidden rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] sm:grid-cols-4 sm:divide-y-0">
        {[
          { label: "QR visits", value: totals.qr_visits },
          { label: "Est. unique", value: totals.unique_sessions },
          { label: "Selfie searches", value: totals.selfie_searches },
          { label: "Downloads", value: totals.downloads },
        ].map((s) => (
          <div key={s.label} className="px-5 py-4 sm:py-5">
            <p className="text-xs font-medium text-[#5d6058]">{s.label}</p>
            <p className="mt-1.5 text-3xl font-bold tracking-tight text-[#1a1d1b]">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="border-b border-[#d7d2c4] bg-[#f4f1e8]/70 text-xs font-medium text-[#5d6058]">
            <tr>
              <th className="px-5 py-3">Event</th>
              <th className="px-5 py-3">Date</th>
              <th className="px-5 py-3">QR visits</th>
              <th className="px-5 py-3">Downloads</th>
              <th className="px-5 py-3">Searches</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e6e1d4]">
            {events.map((ev) => (
              <tr key={ev.event_id} className="hover:bg-[#f4f1e8]/50">
                <td className="px-5 py-3.5 font-medium text-[#1a1d1b]">{ev.title}</td>
                <td className="px-5 py-3.5 text-xs text-[#5d6058]">{ev.event_date}</td>
                <td className="px-5 py-3.5">{ev.qr_visits}</td>
                <td className="px-5 py-3.5">{ev.downloads}</td>
                <td className="px-5 py-3.5">{ev.selfie_searches}</td>
                <td className="px-5 py-3.5 text-right">
                  <Link
                    href={`/events/${ev.event_id}?tab=analytics`}
                    prefetch={true}
                    className="text-xs font-semibold text-[#0e4332] hover:underline"
                  >
                    View details
                  </Link>
                </td>
              </tr>
            ))}
            {events.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-sm text-[#5d6058]">
                  Create an event to start tracking guest activity.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function StudioAnalyticsPage() {
  return (
    <Suspense fallback={<AnalyticsPageSkeleton />}>
      <AnalyticsContent />
    </Suspense>
  );
}

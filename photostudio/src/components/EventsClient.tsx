"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  ExternalLink,
  Image as ImageIcon,
  Plus,
  QrCode,
  Search,
  Users,
} from "lucide-react";
import { useStudioCache } from "@/components/StudioCacheProvider";

interface EventListItem {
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

const statusColors: Record<string, string> = {
  published: "bg-[#e7efe9] text-[#0e4332] border-[#0e4332]/20",
  draft: "bg-[#ebe6d9] text-[#4c4f48] border-[#d7d2c4]",
  unpublished: "bg-[#f5ecd8] text-[#7a5414] border-[#b68436]/30",
  archived: "bg-rose-50 text-rose-700 border-rose-200",
};

function EmptyGalleryIllustration() {
  return (
    <svg
      width="112"
      height="96"
      viewBox="0 0 112 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="mx-auto"
    >
      <path d="M56 6L34 24H78L56 6Z" stroke="#0e4332" strokeWidth="2.2" strokeLinejoin="round" />
      <circle cx="56" cy="6" r="2.5" fill="#0e4332" />
      <rect x="14" y="24" width="84" height="62" rx="3" stroke="#0e4332" strokeWidth="2.2" />
      <rect x="20" y="30" width="72" height="50" rx="1.5" stroke="#0e4332" strokeWidth="1.6" />
      <circle cx="72" cy="46" r="7" stroke="#0e4332" strokeWidth="1.8" />
      <path
        d="M20 71L39 51L56 66L67 57L92 77"
        stroke="#0e4332"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function EventsClient({
  initialEvents,
  eventBaseUrl,
}: {
  initialEvents: EventListItem[];
  eventBaseUrl: string;
}) {
  const router = useRouter();
  const cache = useStudioCache();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Always seed the client cache with fresh server data so switching back
  // paints instantaneously from memory with 0 network requests.
  useEffect(() => {
    cache.setEvents(initialEvents);
    for (const ev of initialEvents.slice(0, 12)) {
      router.prefetch(`/events/${ev.id}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEvents]);

  const events = cache.events ?? initialEvents;

  const filtered = events.filter((ev) => {
    const matchesSearch = ev.title.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || ev.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalPhotos = events.reduce((sum, e) => sum + e.photo_count, 0);
  const totalVisits = events.reduce((sum, e) => sum + e.visit_count, 0);
  const liveCount = events.filter((e) => e.status === "published").length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-4xl font-bold tracking-tight text-[#1a1d1b]">Events</h1>
          <p className="mt-1 text-sm text-[#5d6058]">Manage and share your galleries.</p>
        </div>
        <Link
          href="/events/new"
          prefetch={true}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0e4332] px-5 py-3 text-sm font-medium text-white shadow-xs transition hover:bg-[#0a3326] sm:w-auto sm:py-2.5"
        >
          <Plus className="h-4 w-4" />
          Create event
        </Link>
      </div>

      {/* Unified divided KPI strip */}
      <div className="grid grid-cols-3 divide-x divide-[#d7d2c4] rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        {[
          { label: "Live events", value: liveCount },
          { label: "Photos uploaded", value: totalPhotos },
          { label: "Guest visits", value: totalVisits },
        ].map((stat) => (
          <div key={stat.label} className="px-3.5 py-4 sm:px-6 sm:py-5">
            <p className="truncate text-xs font-medium text-[#5d6058] sm:text-sm">{stat.label}</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-[#1a1d1b] sm:text-3xl">
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Your events section */}
      <div className="space-y-4">
        <h2 className="text-2xl font-bold tracking-tight text-[#1a1d1b]">Your events</h2>

        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5d6058]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search events"
              className="w-full rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] py-2.5 pl-10 pr-3 text-sm text-[#1a1d1b] outline-none placeholder:text-[#7c7e74] focus:border-[#0e4332]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-3 py-2.5 text-sm text-[#1a1d1b] outline-none focus:border-[#0e4332]"
          >
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="unpublished">Unpublished</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="px-4 py-10 text-center sm:py-14">
            <EmptyGalleryIllustration />
            <h3 className="mt-6 text-2xl font-bold tracking-tight text-[#1a1d1b]">
              {events.length === 0 ? "Your first event awaits" : "No matching events"}
            </h3>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-[#5d6058]">
              {events.length === 0
                ? "Create an event to start sharing photos with your guests."
                : "No events match your current search or status filter."}
            </p>
            {events.length === 0 && (
              <Link
                href="/events/new"
                prefetch={true}
                className="mt-6 inline-flex w-full max-w-xs items-center justify-center rounded-xl border-[1.5px] border-[#0e4332] bg-[#fbf9f3] px-6 py-3 text-sm font-semibold text-[#0e4332] transition hover:bg-[#0e4332]/5"
              >
                Create your first event
              </Link>
            )}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-col justify-between rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-5 transition hover:border-[#0e4332]/40"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={`/events/${ev.id}`}
                      prefetch={true}
                      className="text-lg font-semibold tracking-tight text-[#1a1d1b] hover:text-[#0e4332] hover:underline"
                    >
                      {ev.title}
                    </Link>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${
                        statusColors[ev.status] ?? statusColors.draft
                      }`}
                    >
                      {ev.status}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5d6058]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {ev.event_date}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon className="h-3.5 w-3.5" />
                      {ev.photo_count} photos
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {ev.visit_count} visits
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded-md bg-[#ebe6d9] px-2 py-0.5 text-[#4c4f48]">
                      {ev.access_mode === "private_code" ? "Private code" : "Unlisted link"}
                    </span>
                    {ev.allow_browse && (
                      <span className="rounded-md bg-[#e7efe9] px-2 py-0.5 text-[#0e4332]">
                        Browse enabled
                      </span>
                    )}
                    {ev.allow_face_search && (
                      <span className="rounded-md bg-[#f5ecd8] px-2 py-0.5 text-[#7a5414]">
                        Selfie search
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[#e6e1d4] pt-4">
                  <Link
                    href={`/events/${ev.id}`}
                    prefetch={true}
                    className="rounded-lg bg-[#0e4332] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#0a3326]"
                  >
                    Manage event
                  </Link>
                  <Link
                    href={`/events/${ev.id}?tab=qr`}
                    prefetch={true}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#d7d2c4] bg-white/60 px-3 py-1.5 text-xs font-medium text-[#1a1d1b] hover:bg-[#ebe6d9]"
                  >
                    <QrCode className="h-3.5 w-3.5 text-[#0e4332]" />
                    QR code
                  </Link>
                  <a
                    href={`${eventBaseUrl.replace(/\/$/, "")}/e/${ev.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#d7d2c4] bg-white/60 px-3 py-1.5 text-xs font-medium text-[#1a1d1b] hover:bg-[#ebe6d9]"
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-[#0e4332]" />
                    Guest view
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function EventsPageSkeleton() {
  return (
    <div className="mx-auto max-w-5xl animate-pulse space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-10 w-36 rounded-xl bg-[#e6e1d4]" />
          <div className="h-4 w-56 rounded-lg bg-[#ebe6d9]" />
        </div>
        <div className="h-10 w-36 rounded-xl bg-[#e6e1d4]" />
      </div>

      <div className="grid grid-cols-3 divide-x divide-[#d7d2c4] rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2 px-4 py-5">
            <div className="h-3.5 w-20 rounded bg-[#ebe6d9]" />
            <div className="h-8 w-12 rounded bg-[#e6e1d4]" />
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="space-y-4 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-5"
          >
            <div className="h-5 w-44 rounded bg-[#e6e1d4]" />
            <div className="h-3.5 w-52 rounded bg-[#ebe6d9]" />
            <div className="flex gap-2 pt-3">
              <div className="h-7 w-24 rounded-lg bg-[#e6e1d4]" />
              <div className="h-7 w-20 rounded-lg bg-[#ebe6d9]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AnalyticsPageSkeleton() {
  return (
    <div className="mx-auto max-w-5xl animate-pulse space-y-6">
      <div className="space-y-2">
        <div className="h-10 w-40 rounded-xl bg-[#e6e1d4]" />
        <div className="h-4 w-64 rounded-lg bg-[#ebe6d9]" />
      </div>

      <div className="grid grid-cols-2 divide-x divide-y divide-[#d7d2c4] overflow-hidden rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] sm:grid-cols-4 sm:divide-y-0">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2 px-5 py-5">
            <div className="h-3.5 w-20 rounded bg-[#ebe6d9]" />
            <div className="h-8 w-14 rounded bg-[#e6e1d4]" />
          </div>
        ))}
      </div>

      <div className="space-y-3 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-8 w-full rounded-lg bg-[#ebe6d9]" />
        ))}
      </div>
    </div>
  );
}

export function EventDetailSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse space-y-6">
      <div className="h-4 w-28 rounded bg-[#ebe6d9]" />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-9 w-64 rounded-xl bg-[#e6e1d4]" />
          <div className="h-4 w-44 rounded bg-[#ebe6d9]" />
        </div>
        <div className="h-9 w-28 rounded-xl bg-[#e6e1d4]" />
      </div>
      <div className="flex gap-2 overflow-hidden">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-9 w-28 shrink-0 rounded-xl bg-[#ebe6d9]" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div key={i} className="aspect-square rounded-xl bg-[#e6e1d4]" />
        ))}
      </div>
    </div>
  );
}

export function SettingsPageSkeleton() {
  return (
    <div className="mx-auto max-w-2xl animate-pulse space-y-6">
      <div className="space-y-2">
        <div className="h-10 w-52 rounded-xl bg-[#e6e1d4]" />
        <div className="h-4 w-48 rounded bg-[#ebe6d9]" />
      </div>
      <div className="space-y-4 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-6">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2">
            <div className="h-3.5 w-24 rounded bg-[#ebe6d9]" />
            <div className="h-10 w-full rounded-xl bg-[#e6e1d4]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DashboardLoading() {
  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header skeleton */}
      <div className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-200" />
            <div className="space-y-1.5">
              <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
              <div className="h-2.5 w-16 animate-pulse rounded bg-slate-100" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-200" />
            <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-200" />
          </div>
        </div>
      </div>

      {/* Main dashboard skeleton */}
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="space-y-2">
          <div className="h-7 w-56 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-slate-200/70" />
        </div>

        {/* KPI cards skeleton */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div className="h-3 w-24 animate-pulse rounded bg-slate-200" />
                <div className="h-8 w-8 animate-pulse rounded-lg bg-slate-100" />
              </div>
              <div className="mt-3 h-7 w-28 animate-pulse rounded bg-slate-200" />
              <div className="mt-2 h-3 w-36 animate-pulse rounded bg-slate-100" />
            </div>
          ))}
        </div>

        {/* Filter pills + export toolbar skeleton */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-8 w-20 animate-pulse rounded-full bg-slate-200"
              />
            ))}
          </div>
          <div className="h-8 w-28 animate-pulse rounded-xl bg-slate-200" />
        </div>

        {/* Room cards grid skeleton */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="h-1.5 w-full bg-slate-200" />
              <div className="space-y-4 p-4">
                <div className="flex items-start justify-between">
                  <div className="space-y-2">
                    <div className="h-5 w-24 animate-pulse rounded bg-slate-200" />
                    <div className="h-3.5 w-32 animate-pulse rounded bg-slate-100" />
                  </div>
                  <div className="h-5 w-16 animate-pulse rounded-full bg-slate-200" />
                </div>
                <div className="h-14 w-full animate-pulse rounded-xl bg-slate-100" />
                <div className="h-5 w-28 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="flex gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-3">
                <div className="h-8 flex-1 animate-pulse rounded-xl bg-slate-200" />
                <div className="h-8 w-16 animate-pulse rounded-xl bg-slate-200" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

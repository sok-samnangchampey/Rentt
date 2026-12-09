export default function TenantsLoading() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="h-9 w-40 animate-pulse rounded-xl bg-slate-200" />
          <div className="h-8 w-24 animate-pulse rounded-lg bg-slate-200" />
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="h-7 w-64 animate-pulse rounded-lg bg-slate-200" />
            <div className="h-4 w-96 max-w-full animate-pulse rounded bg-slate-200/70" />
          </div>
          <div className="h-10 w-28 animate-pulse rounded-xl bg-slate-200" />
        </div>

        <div className="h-10 w-full max-w-md animate-pulse rounded-xl bg-slate-200" />

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="divide-y divide-slate-200">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <div className="space-y-1.5">
                  <div className="h-4 w-40 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-28 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="h-7 w-24 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-8 w-24 animate-pulse rounded-lg bg-slate-200" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TenantsLoading() {
  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200/80 px-5">
          <div className="h-8 w-8 animate-pulse rounded-lg bg-slate-200" />
          <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
        </div>
      </aside>

      <div className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
        <div className="h-8 w-36 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-200" />
      </div>

      <div className="lg:pl-64">
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 sm:py-8 lg:px-8">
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
    </div>
  );
}

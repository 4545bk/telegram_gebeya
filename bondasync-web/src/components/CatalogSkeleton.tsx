export function CatalogSkeleton() {
  return (
    <div
      className="min-h-dvh bg-canvas"
      role="status"
      aria-live="polite"
      aria-label="Loading listings…"
    >
      <div className="border-b border-line bg-canvas pt-[var(--safe-top)]">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:h-16 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="skeleton h-9 w-9 rounded-xl" />
            <div className="skeleton h-5 w-36 rounded-lg" />
          </div>
          <div className="skeleton h-8 w-28 rounded-full" />
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="skeleton h-9 w-72 max-w-full rounded-xl" />
        <div className="skeleton mt-3 h-4 w-56 max-w-full rounded-lg" />

        <div className="mt-7 flex gap-2 overflow-hidden">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="skeleton h-10 w-24 shrink-0 rounded-full"
            />
          ))}
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="flex flex-row gap-3 rounded-2xl border border-line bg-surface p-2.5 sm:flex-col sm:gap-0 sm:p-0"
            >
              <div className="skeleton h-28 w-28 shrink-0 rounded-xl sm:aspect-[4/5] sm:h-auto sm:w-full sm:rounded-none" />
              <div className="flex flex-1 flex-col gap-2 sm:p-3.5">
                <div className="skeleton h-4 w-24 rounded-md" />
                <div className="skeleton h-4 w-full rounded-md" />
                <div className="skeleton h-3 w-2/3 rounded-md" />
                <div className="mt-auto flex gap-2 pt-3">
                  <div className="skeleton h-11 flex-1 rounded-xl" />
                  <div className="skeleton h-11 w-11 rounded-xl" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

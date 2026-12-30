export default function HomeLoading() {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <div className="h-14 border-b border-line bg-surface sm:h-16" />
      <main className="ios-enter mx-auto max-w-7xl px-3 py-6 sm:px-6">
        {/* Search Hero Skeleton */}
        <div className="mx-auto mb-8 max-w-3xl space-y-3">
          <div className="mx-auto h-5 w-64 rounded-full skeleton" />
          <div className="h-14 w-full rounded-full skeleton" />
        </div>

        {/* Product Grid Skeleton */}
        <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="aspect-[3/4] w-full rounded-lg skeleton sm:aspect-square sm:rounded-xl" />
              <div className="h-4 w-5/6 rounded skeleton" />
              <div className="h-5 w-1/2 rounded skeleton" />
              <div className="h-3 w-1/3 rounded skeleton" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

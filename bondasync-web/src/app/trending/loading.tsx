export default function TrendingLoading() {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <div className="h-14 border-b border-line bg-surface sm:h-16" />
      <main className="ios-enter mx-auto max-w-7xl px-3 py-6 sm:px-6">
        <div className="mb-8 h-40 w-full rounded-2xl skeleton" />
        <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="aspect-[3/4] w-full rounded-lg skeleton sm:aspect-square sm:rounded-xl" />
              <div className="h-4 w-5/6 rounded skeleton" />
              <div className="h-5 w-1/2 rounded skeleton" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

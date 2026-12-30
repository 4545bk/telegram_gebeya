export default function ShopLoading() {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <div className="h-14 border-b border-line bg-surface sm:h-16" />
      <div className="border-b border-line bg-surface">
        <div className="ios-enter mx-auto flex max-w-7xl items-center gap-4 px-4 py-6 sm:px-6">
          <div className="h-16 w-16 shrink-0 rounded-2xl skeleton" />
          <div className="flex-1 space-y-2">
            <div className="h-7 w-48 rounded skeleton" />
            <div className="h-4 w-72 max-w-full rounded skeleton" />
          </div>
        </div>
      </div>
      <main className="ios-enter mx-auto max-w-7xl px-3 py-6 sm:px-6">
        <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">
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

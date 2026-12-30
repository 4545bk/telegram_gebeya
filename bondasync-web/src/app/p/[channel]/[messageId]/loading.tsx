export default function ProductLoading() {
  return (
    <div className="min-h-dvh bg-canvas text-ink">
      <div className="h-14 border-b border-line bg-surface sm:h-16" />
      <main className="ios-enter mx-auto max-w-[1480px] px-3 pb-24 pt-4 sm:px-6 sm:pt-6 lg:px-8">
        {/* Mobile Amazon Skeleton */}
        <div className="space-y-4 sm:hidden">
          <div className="flex justify-between">
            <div className="h-4 w-28 rounded skeleton" />
            <div className="h-4 w-12 rounded skeleton" />
          </div>
          <div className="h-5 w-4/5 rounded skeleton" />
          <div className="-mx-3 aspect-[3/4] w-[calc(100%+1.5rem)] skeleton" />
          <div className="h-8 w-40 rounded skeleton" />
          <div className="grid grid-cols-2 gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-14 rounded-xl skeleton" />
            ))}
          </div>
        </div>

        {/* Desktop 3-Column Skeleton */}
        <div className="hidden grid-cols-1 gap-8 sm:grid lg:grid-cols-[minmax(0,6.5fr)_minmax(0,4.5fr)_330px]">
          <div className="flex gap-3.5">
            <div className="flex w-20 flex-col gap-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-20 w-20 rounded-xl skeleton" />
              ))}
            </div>
            <div className="aspect-square flex-1 rounded-2xl skeleton" />
          </div>

          <div className="space-y-4">
            <div className="h-5 w-32 rounded-full skeleton" />
            <div className="h-8 w-4/5 rounded skeleton" />
            <div className="h-10 w-48 rounded skeleton" />
            <div className="grid grid-cols-2 gap-2 pt-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-14 rounded-xl skeleton" />
              ))}
            </div>
          </div>

          <div className="panel space-y-3">
            <div className="h-6 w-32 rounded skeleton" />
            <div className="h-12 w-full rounded-full skeleton" />
            <div className="h-12 w-full rounded-full skeleton" />
          </div>
        </div>
      </main>
    </div>
  );
}

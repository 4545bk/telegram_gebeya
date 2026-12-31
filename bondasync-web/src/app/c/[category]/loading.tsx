export default function CategoryLoading() {
  return (
    <div className="min-h-dvh bg-canvas">
      <div className="h-16 border-b border-line bg-surface" />
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="h-7 w-56 rounded-lg skeleton" />
        <div className="mt-2 h-4 w-80 max-w-full rounded skeleton" />
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="space-y-2">
              <div className="aspect-[3/4] w-full rounded-lg skeleton sm:aspect-square sm:rounded-xl" />
              <div className="h-4 w-5/6 rounded skeleton" />
              <div className="h-5 w-1/2 rounded skeleton" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

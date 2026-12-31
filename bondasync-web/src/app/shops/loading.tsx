export default function ShopsDirectoryLoading() {
  return (
    <div className="min-h-dvh bg-canvas">
      <div className="h-16 border-b border-line bg-surface" />
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="h-7 w-64 rounded-lg skeleton" />
        <div className="mt-2 h-4 w-96 max-w-full rounded skeleton" />
        <div className="mt-6 h-24 w-full rounded-2xl skeleton" />
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-52 rounded-2xl skeleton" />
          ))}
        </div>
      </div>
    </div>
  );
}

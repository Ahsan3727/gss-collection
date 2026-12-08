export default function AdminLoading() {
  return (
    <div
      className="max-w-site mx-auto px-4 md:px-6 py-8 md:py-10 space-y-8"
      role="status"
      aria-label="Loading admin view"
    >
      <div className="border-b border-line pb-6 space-y-2">
        <div className="h-3.5 w-32 skeleton-shimmer" />
        <div className="h-9 w-64 skeleton-shimmer" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-line p-5 space-y-2.5">
            <div className="h-3 w-24 skeleton-shimmer" />
            <div className="h-7 w-32 skeleton-shimmer" />
            <div className="h-3 w-20 skeleton-shimmer" />
          </div>
        ))}
      </div>

      <div className="bg-white border border-line p-5 space-y-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-11 w-full skeleton-shimmer" />
        ))}
      </div>
      <span className="sr-only">Loading admin dashboard...</span>
    </div>
  );
}

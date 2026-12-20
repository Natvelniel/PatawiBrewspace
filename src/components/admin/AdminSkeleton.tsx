export interface AdminSkeletonProps {
  variant: 'overview' | 'table' | 'cards';
  label?: string;
}

function SkeletonBone({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={`rounded-[var(--ptw-radius-sm)] bg-[var(--color-bg-oat)] motion-safe:animate-pulse ${className}`}
    />
  );
}

export function AdminSkeleton({
  variant,
  label = 'Memuat halaman admin...',
}: AdminSkeletonProps) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="space-y-5">
      <span className="sr-only">{label}</span>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBone className="h-7 w-56" />
          <SkeletonBone className="h-4 w-80 max-w-[75vw]" />
        </div>
        <SkeletonBone className="h-11 w-28 rounded-[var(--ptw-radius-md)]" />
      </div>

      {variant === 'overview' && (
        <>
          <div className="rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
            <div className="flex flex-wrap items-center gap-4">
              <SkeletonBone className="h-7 w-36 rounded-full" />
              <SkeletonBone className="h-11 min-w-[220px] flex-1 rounded-[var(--ptw-radius-md)]" />
              <SkeletonBone className="h-11 w-32 rounded-[var(--ptw-radius-md)]" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4"
              >
                <SkeletonBone className="h-3.5 w-24" />
                <SkeletonBone className="h-7 w-28" />
                <SkeletonBone className="h-3.5 w-32" />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <div className="space-y-4 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5">
              <SkeletonBone className="h-5 w-48" />
              <div className="grid grid-cols-3 gap-3">
                <SkeletonBone className="h-12 w-full" />
                <SkeletonBone className="h-12 w-full" />
                <SkeletonBone className="h-12 w-full" />
              </div>
              <div className="grid grid-cols-7 items-end gap-2 pt-2">
                {['h-10', 'h-16', 'h-12', 'h-20', 'h-8', 'h-14', 'h-6'].map(
                  (h, i) => (
                    <SkeletonBone key={i} className={`w-full ${h}`} />
                  ),
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5">
              <SkeletonBone className="h-5 w-40" />
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <SkeletonBone className="h-4 w-40 max-w-full" />
                    <SkeletonBone className="h-3 w-24" />
                  </div>
                  <SkeletonBone className="h-9 w-20" />
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {variant === 'table' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
            <SkeletonBone className="h-11 min-w-[200px] flex-1 rounded-[var(--ptw-radius-md)]" />
            <SkeletonBone className="h-11 w-36 rounded-[var(--ptw-radius-md)]" />
            <SkeletonBone className="h-11 w-28 rounded-[var(--ptw-radius-md)]" />
          </div>

          <div className="divide-y divide-[var(--color-border)] rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)]">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="flex flex-wrap items-center justify-between gap-4 p-4"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <SkeletonBone className="h-4 w-48 max-w-full" />
                  <SkeletonBone className="h-3.5 w-72 max-w-full" />
                </div>
                <SkeletonBone className="h-7 w-24" />
                <SkeletonBone className="h-9 w-28 rounded-[var(--ptw-radius-md)]" />
              </div>
            ))}
          </div>
        </div>
      )}

      {variant === 'cards' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-4">
            <SkeletonBone className="h-11 min-w-[220px] flex-1 rounded-[var(--ptw-radius-md)]" />
            <SkeletonBone className="h-11 w-40 rounded-[var(--ptw-radius-md)]" />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="space-y-3 rounded-[var(--ptw-radius-md)] border border-[var(--card-border)] bg-[var(--card-bg)] p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-2">
                    <SkeletonBone className="h-5 w-40" />
                    <SkeletonBone className="h-3.5 w-28" />
                  </div>
                  <SkeletonBone className="h-6 w-16" />
                </div>
                <SkeletonBone className="h-10 w-full" />
                <div className="flex gap-2">
                  <SkeletonBone className="h-10 w-24 rounded-[var(--ptw-radius-md)]" />
                  <SkeletonBone className="h-10 w-24 rounded-[var(--ptw-radius-md)]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

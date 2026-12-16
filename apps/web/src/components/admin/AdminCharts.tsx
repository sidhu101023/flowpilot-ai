import type { TrendBucket } from '@/types/admin';

interface StackedTrendChartProps {
  data: TrendBucket[];
  emptyMessage?: string;
}

export function StackedTrendChart({
  data,
  emptyMessage = 'No execution records in this period.',
}: StackedTrendChartProps) {
  const totalAcrossAll = data.reduce(
    (sum, b) => sum + b.completed + b.failed + b.active,
    0
  );
  const maxBucket = Math.max(
    1,
    ...data.map((b) => b.completed + b.failed + b.active)
  );

  if (totalAcrossAll === 0 && data.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-slate-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div>
      <div className="mt-4 flex h-44 items-end justify-between gap-2 px-1">
        {data.map((bucket) => {
          const total = bucket.completed + bucket.failed + bucket.active;
          const totalPct = Math.round((total / maxBucket) * 100);
          const completedPct =
            total > 0 ? Math.round((bucket.completed / total) * totalPct) : 0;
          const failedPct =
            total > 0 ? Math.round((bucket.failed / total) * totalPct) : 0;
          const activePct = Math.max(0, totalPct - completedPct - failedPct);

          return (
            <div key={bucket.label} className="flex flex-1 flex-col items-center gap-2">
              <span className="font-mono text-[11px] font-medium text-slate-500">
                {total}
              </span>
              <div className="flex h-28 w-full max-w-[34px] flex-col justify-end overflow-hidden rounded-lg bg-slate-100">
                {failedPct > 0 && (
                  <div
                    className="w-full bg-rose-500 transition-all"
                    style={{ height: `${failedPct}%` }}
                    title={`${bucket.failed} failed`}
                  />
                )}
                {activePct > 0 && (
                  <div
                    className="w-full bg-amber-400 transition-all"
                    style={{ height: `${activePct}%` }}
                    title={`${bucket.active} active/waiting`}
                  />
                )}
                {completedPct > 0 && (
                  <div
                    className="w-full bg-indigo-600 transition-all"
                    style={{ height: `${completedPct}%` }}
                    title={`${bucket.completed} completed`}
                  />
                )}
              </div>
              <span className="text-[11px] font-medium text-slate-600">
                {bucket.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-indigo-600" />
          Completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
          Active / Waiting
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
          Failed
        </span>
      </div>
    </div>
  );
}

interface BarGrowthChartProps {
  data: Array<{ label: string; count: number }>;
}

export function BarGrowthChart({ data }: BarGrowthChartProps) {
  const maxVal = Math.max(1, ...data.map((d) => d.count));

  return (
    <div className="mt-4 flex h-44 items-end justify-between gap-2 px-1">
      {data.map((item) => {
        const pct = item.count > 0 ? Math.max(8, Math.round((item.count / maxVal) * 100)) : 0;
        return (
          <div key={item.label} className="flex flex-1 flex-col items-center gap-2">
            <span className="font-mono text-[11px] font-medium text-slate-500">
              {item.count}
            </span>
            <div className="flex h-28 w-full max-w-[34px] flex-col justify-end overflow-hidden rounded-lg bg-slate-100">
              {pct > 0 && (
                <div
                  className="w-full rounded-t-md bg-emerald-500 transition-all"
                  style={{ height: `${pct}%` }}
                  title={`${item.count} registrations`}
                />
              )}
            </div>
            <span className="text-[11px] font-medium text-slate-600">
              {item.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

interface OutcomeBreakdownProps {
  completed: number;
  failed: number;
  cancelled: number;
  activeOrWaiting: number;
}

export function OutcomeBreakdownChart({
  completed,
  failed,
  cancelled,
  activeOrWaiting,
}: OutcomeBreakdownProps) {
  const total = Math.max(1, completed + failed + cancelled + activeOrWaiting);
  const successRate = Math.round((completed / total) * 100);

  const rows = [
    { label: 'Successful', count: completed, color: 'bg-emerald-500' },
    { label: 'Active / Waiting', count: activeOrWaiting, color: 'bg-blue-500' },
    { label: 'Failed', count: failed, color: 'bg-rose-500' },
    { label: 'Cancelled', count: cancelled, color: 'bg-slate-400' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <div>
          <p className="text-3xl font-bold tracking-tight text-slate-900">
            {successRate}%
          </p>
          <p className="text-xs text-slate-500">Overall completion ratio</p>
        </div>
        <span className="font-mono text-xs text-slate-500">
          {completed + failed + cancelled + activeOrWaiting} total runs
        </span>
      </div>

      {/* Segmented horizontal bar */}
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
        {rows.map((r) => {
          const widthPct = (r.count / total) * 100;
          if (widthPct <= 0) return null;
          return (
            <div
              key={r.label}
              className={`${r.color} transition-all`}
              style={{ width: `${widthPct}%` }}
              title={`${r.label}: ${r.count}`}
            />
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2.5 pt-1">
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
          >
            <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
              <span className={`h-2.5 w-2.5 rounded-full ${r.color}`} />
              {r.label}
            </span>
            <span className="font-mono text-xs font-semibold text-slate-900">
              {r.count}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface ProgressBarProps {
  value: number;
  tone?: 'brand' | 'success' | 'warning' | 'danger';
  showLabel?: boolean;
  heightClass?: string;
}

const BAR_COLORS = {
  brand: 'bg-blue-600',
  success: 'bg-emerald-600',
  warning: 'bg-amber-500',
  danger: 'bg-rose-600',
};

export function ProgressBar({
  value,
  tone = 'brand',
  showLabel = false,
  heightClass = 'h-2',
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div className="flex items-center gap-2.5">
      <div
        className={`w-full overflow-hidden rounded-full bg-slate-100 ${heightClass}`}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${BAR_COLORS[tone]}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
      {showLabel && (
        <span className="w-9 text-right font-mono text-xs font-medium text-slate-600">
          {clamped}%
        </span>
      )}
    </div>
  );
}

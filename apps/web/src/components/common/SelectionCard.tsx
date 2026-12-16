import type { ReactNode } from 'react';
import { Check } from 'lucide-react';

export interface SelectionCardProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  selected: boolean;
  onSelect: () => void;
  selectionMode?: 'single' | 'multiple';
  badge?: string;
}

export function SelectionCard({
  title,
  description,
  icon,
  selected,
  onSelect,
  selectionMode = 'single',
  badge,
}: SelectionCardProps) {
  return (
    <button
      type="button"
      role={selectionMode === 'single' ? 'radio' : 'checkbox'}
      aria-checked={selected}
      onClick={onSelect}
      className={[
        'group relative flex w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition-all duration-150',
        selected
          ? 'border-indigo-600 bg-indigo-50/60 shadow-subtle ring-1 ring-indigo-600/20'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70',
      ].join(' ')}
    >
      {icon && (
        <span
          className={[
            'mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors',
            selected
              ? 'bg-navy-900 text-white'
              : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200/70 group-hover:text-slate-900',
          ].join(' ')}
        >
          {icon}
        </span>
      )}

      <div className="min-w-0 flex-1 pr-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">{title}</span>
          {badge && (
            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
              {badge}
            </span>
          )}
        </div>
        {description && (
          <p className="mt-1 text-xs leading-relaxed text-slate-600">{description}</p>
        )}
      </div>

      <span
        aria-hidden="true"
        className={[
          'absolute right-4 top-4 inline-flex h-5 w-5 items-center justify-center border transition-all',
          selectionMode === 'single' ? 'rounded-full' : 'rounded-md',
          selected
            ? 'border-indigo-600 bg-indigo-600 text-white'
            : 'border-slate-300 bg-white group-hover:border-slate-400',
        ].join(' ')}
      >
        {selected &&
          (selectionMode === 'single' ? (
            <span className="h-2 w-2 rounded-full bg-white" />
          ) : (
            <Check className="h-3.5 w-3.5 stroke-[2.5]" />
          ))}
      </span>
    </button>
  );
}

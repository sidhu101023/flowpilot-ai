import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: ReactNode;
  accent?: 'blue' | 'emerald' | 'amber' | 'slate';
  to?: string;
}

const ACCENT_BOX = {
  blue: 'bg-blue-50 text-blue-600 ring-blue-100',
  emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-100',
  amber: 'bg-amber-50 text-amber-600 ring-amber-100',
  slate: 'bg-slate-100 text-slate-700 ring-slate-200',
};

export function StatCard({
  label,
  value,
  sublabel,
  icon,
  accent = 'blue',
  to,
}: StatCardProps) {
  const content = (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-subtle transition-all hover:border-slate-300 hover:shadow-card">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <span
          className={`inline-flex h-9 w-9 items-center justify-center rounded-xl ring-1 ${ACCENT_BOX[accent]}`}
        >
          {icon}
        </span>
      </div>
      <div className="mt-3">
        <p className="text-2xl font-bold tracking-tight text-slate-900">{value}</p>
        {sublabel && <p className="mt-1 text-xs text-slate-500">{sublabel}</p>}
      </div>
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="block focus:outline-none">
        {content}
      </Link>
    );
  }
  return content;
}

import type { ReactNode } from 'react';

export interface FeatureCardProps {
  title: string;
  description: string;
  badge?: string;
  icon: ReactNode;
}

export function FeatureCard({ title, description, badge, icon }: FeatureCardProps) {
  return (
    <article className="group flex h-full flex-col rounded-2xl border border-slate-200/90 bg-white p-6 shadow-subtle transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-card">
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 ring-1 ring-indigo-100 transition-colors group-hover:bg-navy-900 group-hover:text-white group-hover:ring-navy-900">
          {icon}
        </div>
        {badge && (
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            {badge}
          </span>
        )}
      </div>

      <h3 className="mt-5 text-base font-semibold tracking-tight text-slate-900">
        {title}
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
    </article>
  );
}

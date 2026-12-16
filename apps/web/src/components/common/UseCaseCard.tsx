import type { ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';

export interface UseCaseCardProps {
  badge: string;
  title: string;
  subtitle: string;
  icon: ReactNode;
  items: Array<{
    title: string;
    description: string;
  }>;
  accent?: 'indigo' | 'navy';
}

export function UseCaseCard({
  badge,
  title,
  subtitle,
  icon,
  items,
  accent = 'indigo',
}: UseCaseCardProps) {
  const badgeClasses =
    accent === 'navy'
      ? 'bg-slate-900 text-white'
      : 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/70';

  return (
    <article className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 shadow-subtle">
      <div className="flex items-center justify-between gap-3">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${badgeClasses}`}
        >
          {badge}
        </span>
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 text-slate-700 ring-1 ring-slate-200">
          {icon}
        </span>
      </div>

      <h3 className="mt-5 text-xl font-semibold tracking-tight text-slate-900">
        {title}
      </h3>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{subtitle}</p>

      <ul className="mt-6 space-y-4 border-t border-slate-100 pt-5">
        {items.map((item) => (
          <li key={item.title} className="flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-medium text-slate-900">{item.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                {item.description}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </article>
  );
}

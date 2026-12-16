import { AppWindow, CopyX, Repeat, ShieldAlert } from 'lucide-react';
import { PROBLEM_ITEMS, type ProblemItem } from '@/constants/landingContent';

const ICON_MAP: Record<ProblemItem['iconName'], typeof Repeat> = {
  Repeat,
  AppWindow,
  CopyX,
  ShieldAlert,
};

export function ProblemSection() {
  return (
    <section className="border-b border-slate-200/80 bg-slate-50 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
            Why FlowPilot AI
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Stop losing hours to fragmented desktop routines
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Students and developers repeat the same organizational and setup steps every week
            because existing scripts and chat prompts are brittle, isolated, and hard to trust.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PROBLEM_ITEMS.map((item) => {
            const Icon = ICON_MAP[item.iconName];
            return (
              <article
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

import { HOW_IT_WORKS_STEPS } from '@/constants/landingContent';

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="border-b border-slate-200/80 bg-slate-50 py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
            How It Works
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            From template discovery to monitored execution in four steps
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Stay in full control of your desktop environment while FlowPilot AI handles the
            heavy lifting.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS_STEPS.map((item) => (
            <div
              key={item.step}
              className="relative flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-subtle"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 font-mono text-xs font-semibold text-white">
                  {item.step}
                </span>
                <span className="h-px flex-1 bg-slate-100 ml-3" aria-hidden="true" />
              </div>

              <h3 className="mt-5 text-base font-semibold leading-snug text-slate-900">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

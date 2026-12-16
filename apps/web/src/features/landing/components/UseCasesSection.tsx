import { Link } from 'react-router-dom';
import { ArrowRight, Code2, GraduationCap } from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { UseCaseCard } from '@/components/common/UseCaseCard';
import { USE_CASE_GROUPS } from '@/constants/landingContent';

export function UseCasesSection() {
  const studentGroup = USE_CASE_GROUPS[0];
  const developerGroup = USE_CASE_GROUPS[1];

  return (
    <section id="use-cases" className="bg-slate-50 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
            Use Cases
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Built for how students learn and developers ship
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Start with practical workflows tailored to academic coursework or software
            engineering repositories.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <UseCaseCard
            badge={studentGroup.badge}
            title={studentGroup.audience}
            subtitle={studentGroup.subtitle}
            icon={<GraduationCap className="h-5 w-5 text-indigo-700" />}
            items={studentGroup.items}
            accent="indigo"
          />

          <UseCaseCard
            badge={developerGroup.badge}
            title={developerGroup.audience}
            subtitle={developerGroup.subtitle}
            icon={<Code2 className="h-5 w-5 text-slate-800" />}
            items={developerGroup.items}
            accent="navy"
          />
        </div>

        {/* Final CTA */}
        <div className="mt-16 rounded-3xl bg-navy-900 px-6 py-12 text-center shadow-elevated sm:px-12 sm:py-14">
          <h2 className="mx-auto max-w-2xl text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Stop Repeating Tasks. Start Building Workflows.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Create your FlowPilot AI account, configure your workspace preferences in two
            minutes, and get ready for automated, approval-gated execution.
          </p>
          <div className="mt-7 flex justify-center">
            <Link to="/register">
              <PrimaryButton
                size="lg"
                className="bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700"
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Get Started
              </PrimaryButton>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

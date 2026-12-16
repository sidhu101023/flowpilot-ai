import { Link } from 'react-router-dom';
import { ArrowRight, Compass, ShieldCheck } from 'lucide-react';
import { PrimaryButton } from '@/components/common/PrimaryButton';
import { SecondaryButton } from '@/components/common/SecondaryButton';
import { HeroWorkflowPreview } from './HeroWorkflowPreview';

export function HeroSection() {
  const scrollToLibrary = () => {
    const el = document.getElementById('workflow-library');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      id="home"
      className="relative overflow-hidden border-b border-slate-200/80 bg-white bg-grid-slate"
    >
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50/80 px-3 py-1 text-xs font-medium text-indigo-800">
              <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
              Permission-Gated Desktop AI Workflows
            </div>

            <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.12]">
              Build Once. Automate Forever.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Your intelligent workflow companion. Discover, customize and execute
              AI-powered workflows that handle repetitive tasks across your desktop.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <SecondaryButton
                size="lg"
                onClick={scrollToLibrary}
                leftIcon={<Compass className="h-4 w-4 text-indigo-600" />}
              >
                Explore Workflows
              </SecondaryButton>

              <Link to="/register">
                <PrimaryButton
                  size="lg"
                  className="w-full sm:w-auto"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Get Started
                </PrimaryButton>
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-slate-200/80 pt-6 sm:max-w-lg">
              <div>
                <p className="text-sm font-semibold text-slate-900">Pre-built</p>
                <p className="mt-0.5 text-xs text-slate-500">Curated templates</p>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">Natural Language</p>
                <p className="mt-0.5 text-xs text-slate-500">Task customization</p>
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">Human-Approved</p>
                <p className="mt-0.5 text-xs text-slate-500">Safe execution gates</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <HeroWorkflowPreview />
          </div>
        </div>
      </div>
    </section>
  );
}

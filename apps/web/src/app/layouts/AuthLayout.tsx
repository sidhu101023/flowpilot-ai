import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footerPrompt: ReactNode;
}

const TRUST_HIGHLIGHTS = [
  'Pre-built workflow templates for students & developers',
  'Natural-language customization without complex setup',
  'Explicit human approval gates before sensitive actions',
];

export function AuthLayout({
  title,
  subtitle,
  children,
  footerPrompt,
}: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto grid min-h-screen max-w-7xl lg:grid-cols-12">
        {/* Left brand & value panel (desktop) */}
        <aside className="hidden flex-col justify-between bg-navy-900 p-10 text-white lg:col-span-5 lg:flex">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to FlowPilot AI
            </Link>

            <div className="mt-10 flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
                  <path
                    d="M5 7.5C5 6.11929 6.11929 5 7.5 5H13.5C14.8807 5 16 6.11929 16 7.5C16 8.88071 14.8807 10 13.5 10H10.5C9.11929 10 8 11.1193 8 12.5V19"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                  />
                  <path
                    d="M12.5 14.5H16.5C17.8807 14.5 19 15.6193 19 17C19 18.3807 17.8807 19.5 16.5 19.5H14"
                    stroke="#818CF8"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                  />
                  <circle cx="17.5" cy="7.5" r="2" fill="#6366F1" />
                </svg>
              </span>
              <div>
                <p className="text-lg font-semibold tracking-tight">FlowPilot AI</p>
                <p className="text-xs text-slate-400">Agentic Workflow Platform</p>
              </div>
            </div>

            <h2 className="mt-10 text-3xl font-semibold leading-tight tracking-tight text-white">
              Build Once. Automate Forever.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Turn repetitive coursework, documentation, and repository routines into
              reusable, permission-gated AI workflows.
            </p>

            <ul className="mt-8 space-y-3.5">
              {TRUST_HIGHLIGHTS.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-slate-200">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
              <ShieldCheck className="h-4 w-4" />
              Phase 1 Frontend Preview
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Authentication currently runs in local mock mode while FastAPI + JWT backend
              integration is prepared for Phase 2.
            </p>
          </div>
        </aside>

        {/* Right form panel */}
        <main className="flex flex-col justify-center px-4 py-10 sm:px-8 lg:col-span-7 lg:px-14">
          <div className="mx-auto w-full max-w-md">
            <div className="mb-8 flex items-center justify-between lg:hidden">
              <BrandLogo to="/" />
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Home
              </Link>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                  {title}
                </h1>
                <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>
              </div>

              <div className="mt-6">{children}</div>
            </div>

            <div className="mt-6 text-center text-sm text-slate-600">{footerPrompt}</div>
          </div>
        </main>
      </div>
    </div>
  );
}

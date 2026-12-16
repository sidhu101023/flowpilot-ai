import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, Mail, Shield, FileText } from 'lucide-react';
import { BrandLogo } from '@/components/common/BrandLogo';
import { Modal } from '@/components/common/Modal';

type FooterDialogType = 'docs' | 'contact' | 'privacy' | 'terms' | null;

export function Footer() {
  const [activeDialog, setActiveDialog] = useState<FooterDialogType>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const handleSectionScroll = (hash: string) => {
    const id = hash.replace('#', '');
    if (location.pathname === '/') {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.history.replaceState(null, '', `/${hash}`);
        return;
      }
    }
    navigate(`/${hash}`);
  };

  return (
    <>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
          <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-1">
              <BrandLogo to="/" showTagline />
              <p className="mt-4 text-sm leading-relaxed text-slate-600">
                An installable AI-powered agentic workflow platform built for students and
                developers. Discover templates, review plans, and automate safely.
              </p>
              <p className="mt-4 text-xs text-slate-400">
                Ready for FastAPI, PostgreSQL &amp; Rings workflow integration.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                Product
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => handleSectionScroll('#features')}
                    className="transition-colors hover:text-indigo-700"
                  >
                    Features
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleSectionScroll('#how-it-works')}
                    className="transition-colors hover:text-indigo-700"
                  >
                    How It Works
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleSectionScroll('#workflow-library')}
                    className="transition-colors hover:text-indigo-700"
                  >
                    Workflow Library
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleSectionScroll('#use-cases')}
                    className="transition-colors hover:text-indigo-700"
                  >
                    Use Cases
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                Resources
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveDialog('docs')}
                    className="transition-colors hover:text-indigo-700"
                  >
                    Documentation
                  </button>
                </li>
                <li>
                  <Link to="/register" className="transition-colors hover:text-indigo-700">
                    Create Workspace
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="transition-colors hover:text-indigo-700">
                    Sign In
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveDialog('contact')}
                    className="transition-colors hover:text-indigo-700"
                  >
                    Contact Support
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                Legal &amp; Trust
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveDialog('privacy')}
                    className="transition-colors hover:text-indigo-700"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setActiveDialog('terms')}
                    className="transition-colors hover:text-indigo-700"
                  >
                    Terms of Service
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-4 border-t border-slate-100 pt-7 text-xs text-slate-500 sm:flex-row sm:items-center">
            <p>&copy; {new Date().getFullYear()} FlowPilot AI. All rights reserved.</p>
            <p>Phase 1 Frontend Preview — Public Website &amp; Onboarding</p>
          </div>
        </div>
      </footer>

      <Modal
        isOpen={activeDialog === 'docs'}
        onClose={() => setActiveDialog(null)}
        title="FlowPilot AI Documentation (Preview)"
        subtitle="Phase 1 architecture & workflow package overview"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5">
            <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
            <p className="text-xs leading-relaxed text-slate-700">
              Full interactive docs and CLI references will publish alongside the FastAPI
              workflow engine in Phase 2.
            </p>
          </div>
          <div className="space-y-2">
            <h4 className="font-semibold text-slate-900">How Workflow Packages Work</h4>
            <p className="leading-relaxed">
              Each FlowPilot workflow combines a validated template manifest, natural-language
              task inputs, and explicit permission gates for sensitive desktop operations.
            </p>
          </div>
          <div className="space-y-2">
            <h4 className="font-semibold text-slate-900">Planned Backend Integration</h4>
            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600">
              <li>FastAPI REST &amp; WebSocket endpoints for live execution monitoring</li>
              <li>PostgreSQL persistence for workspaces, templates, and audit logs</li>
              <li>JWT authentication &amp; role-based permission approvals</li>
              <li>Rings workflow package execution compatibility</li>
            </ul>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={activeDialog === 'contact'}
        onClose={() => setActiveDialog(null)}
        title="Contact FlowPilot AI"
        subtitle="Questions, campus pilots, or developer feedback"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
            <div>
              <p className="font-medium text-slate-900">Product &amp; Support</p>
              <p className="mt-0.5 text-xs text-slate-600">
                Reach the engineering team at{' '}
                <a
                  href="mailto:hello@flowpilot.ai"
                  className="font-medium text-indigo-700 underline underline-offset-2"
                >
                  hello@flowpilot.ai
                </a>
              </p>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-slate-500">
            Student teams, university clubs, and developer organizations can also preview the
            workspace onboarding flow directly from Get Started.
          </p>
        </div>
      </Modal>

      <Modal
        isOpen={activeDialog === 'privacy'}
        onClose={() => setActiveDialog(null)}
        title="Privacy Policy"
        subtitle="How FlowPilot AI handles your data in Phase 1"
      >
        <div className="space-y-3 leading-relaxed">
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
            <p className="text-xs text-slate-700">
              In this frontend-only preview, no passwords are stored in browser storage and no
              data is transmitted to external AI providers.
            </p>
          </div>
          <p>
            Onboarding preferences and mock session metadata are stored locally in your
            browser solely to preserve multi-step progress across page refreshes.
          </p>
          <p>
            In Phase 2, authentication and workspace records will be secured via JWT sessions
            and encrypted PostgreSQL storage with configurable local-first AI execution.
          </p>
        </div>
      </Modal>

      <Modal
        isOpen={activeDialog === 'terms'}
        onClose={() => setActiveDialog(null)}
        title="Terms of Service"
        subtitle="FlowPilot AI platform usage terms"
      >
        <div className="space-y-3 leading-relaxed">
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
            <p className="text-xs text-slate-700">
              FlowPilot AI enforces human-in-the-loop approvals for sensitive file system or
              command-line actions.
            </p>
          </div>
          <p>
            By creating a workspace, you agree to review generated execution plans carefully
            before approving sensitive operations and to use shared workflow packages
            responsibly within your academic or development environments.
          </p>
        </div>
      </Modal>
    </>
  );
}

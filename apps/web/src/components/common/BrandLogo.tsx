import { Link } from 'react-router-dom';

interface BrandLogoProps {
  to?: string;
  size?: 'sm' | 'md';
  showTagline?: boolean;
}

export function BrandLogo({ to = '/', size = 'md', showTagline = false }: BrandLogoProps) {
  const iconBox = size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 rounded-xl';
  const textSize = size === 'sm' ? 'text-base' : 'text-lg';

  const content = (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`${iconBox} inline-flex items-center justify-center bg-navy-900 text-white shadow-subtle ring-1 ring-indigo-500/20`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-5 w-5"
          aria-hidden="true"
        >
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
      <span className="flex flex-col leading-tight">
        <span className={`${textSize} font-semibold tracking-tight text-slate-900`}>
          FlowPilot <span className="text-indigo-600">AI</span>
        </span>
        {showTagline && (
          <span className="text-[11px] font-medium text-slate-500">
            Agentic Workflow Companion
          </span>
        )}
      </span>
    </span>
  );

  if (!to) {
    return content;
  }

  return (
    <Link to={to} className="inline-flex items-center focus:outline-none">
      {content}
    </Link>
  );
}

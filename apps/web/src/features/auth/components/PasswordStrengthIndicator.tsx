import { Check, Circle } from 'lucide-react';
import { evaluatePasswordStrength } from '@/utils/validation';

interface PasswordStrengthIndicatorProps {
  password: string;
}

export function PasswordStrengthIndicator({ password }: PasswordStrengthIndicatorProps) {
  const result = evaluatePasswordStrength(password);

  const barColors: Record<number, string> = {
    0: 'bg-slate-200',
    1: 'bg-rose-500',
    2: 'bg-amber-500',
    3: 'bg-indigo-500',
    4: 'bg-emerald-600',
  };

  const labelColors: Record<number, string> = {
    0: 'text-slate-400',
    1: 'text-rose-600',
    2: 'text-amber-600',
    3: 'text-indigo-700',
    4: 'text-emerald-700',
  };

  const requirements = [
    { label: 'At least 8 characters', met: result.checks.minLength },
    {
      label: 'Uppercase & lowercase letters',
      met: result.checks.hasUppercase && result.checks.hasLowercase,
    },
    { label: 'At least one number', met: result.checks.hasNumber },
    { label: 'Special character (recommended)', met: result.checks.hasSpecial },
  ];

  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600">Password strength</span>
        <span className={`font-semibold ${labelColors[result.score]}`}>
          {password ? result.label : 'Enter a password'}
        </span>
      </div>

      <div className="mt-2 grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((level) => (
          <span
            key={level}
            className={[
              'h-1.5 rounded-full transition-colors duration-200',
              password && result.score >= level ? barColors[result.score] : 'bg-slate-200',
            ].join(' ')}
          />
        ))}
      </div>

      <ul className="mt-2.5 grid grid-cols-1 gap-1 sm:grid-cols-2">
        {requirements.map((req) => (
          <li
            key={req.label}
            className={[
              'flex items-center gap-1.5 text-[11px]',
              req.met ? 'text-emerald-700' : 'text-slate-500',
            ].join(' ')}
          >
            {req.met ? (
              <Check className="h-3 w-3 shrink-0 stroke-[2.5]" aria-hidden="true" />
            ) : (
              <Circle className="h-2.5 w-2.5 shrink-0 text-slate-300" aria-hidden="true" />
            )}
            <span>{req.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

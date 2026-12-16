import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';

export interface FormInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | null;
  hint?: string;
  leftIcon?: ReactNode;
  rightAdornment?: ReactNode;
}

export function FormInput({
  label,
  error,
  hint,
  leftIcon,
  rightAdornment,
  id,
  className = '',
  required,
  ...props
}: FormInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-slate-700"
        >
          {label}
          {required && <span className="ml-0.5 text-rose-500" aria-hidden="true">*</span>}
        </label>
      </div>

      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3.5 inline-flex text-slate-400">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={[
            'h-10 w-full rounded-xl border bg-white text-sm text-slate-900 placeholder:text-slate-400',
            'transition-colors duration-150',
            leftIcon ? 'pl-10' : 'px-3.5',
            rightAdornment ? 'pr-10' : 'pr-3.5',
            error
              ? 'border-rose-300 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15'
              : 'border-slate-200 hover:border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15',
            'focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500',
            className,
          ].join(' ')}
          {...props}
        />
        {rightAdornment && (
          <div className="absolute right-2.5 flex items-center">{rightAdornment}</div>
        )}
      </div>

      {error ? (
        <p id={errorId} className="flex items-center gap-1.5 text-xs font-medium text-rose-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

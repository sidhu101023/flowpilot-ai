import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { FormInput } from './FormInput';

export interface PasswordInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  error?: string | null;
  hint?: string;
  showLeadingIcon?: boolean;
}

export function PasswordInput({
  label,
  error,
  hint,
  showLeadingIcon = true,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <FormInput
      label={label}
      type={visible ? 'text' : 'password'}
      error={error}
      hint={hint}
      leftIcon={showLeadingIcon ? <Lock className="h-4 w-4" /> : undefined}
      rightAdornment={
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
      {...props}
    />
  );
}

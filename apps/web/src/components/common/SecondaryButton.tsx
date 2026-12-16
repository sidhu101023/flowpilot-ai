import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface SecondaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  variant?: 'outline' | 'ghost';
}

const SIZE_CLASSES: Record<NonNullable<SecondaryButtonProps['size']>, string> = {
  sm: 'h-9 px-3.5 text-sm rounded-lg',
  md: 'h-10 px-4 text-sm rounded-xl',
  lg: 'h-11 px-5 text-sm sm:text-base rounded-xl',
};

export function SecondaryButton({
  children,
  size = 'md',
  fullWidth = false,
  leftIcon,
  rightIcon,
  variant = 'outline',
  className = '',
  type = 'button',
  ...props
}: SecondaryButtonProps) {
  const variantClasses =
    variant === 'ghost'
      ? 'border border-transparent bg-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900'
      : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 shadow-subtle';

  return (
    <button
      type={type}
      className={[
        'inline-flex items-center justify-center gap-2 font-medium transition-all duration-150',
        'disabled:cursor-not-allowed disabled:opacity-50',
        variantClasses,
        SIZE_CLASSES[size],
        fullWidth ? 'w-full' : '',
        className,
      ].join(' ')}
      {...props}
    >
      {leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>}
      <span>{children}</span>
      {rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
    </button>
  );
}

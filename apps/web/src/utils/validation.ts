import type { PasswordStrengthResult } from '@/types/auth';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) {
    return 'Email address is required.';
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function validateFullName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'Full name is required.';
  }
  if (trimmed.length < 2) {
    return 'Full name must be at least 2 characters.';
  }
  if (trimmed.length > 80) {
    return 'Full name must be 80 characters or fewer.';
  }
  return null;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= 8,
    hasUppercase: /[A-Z]/.test(password),
    hasLowercase: /[a-z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };

  if (!password) {
    return {
      score: 0,
      label: 'Too weak',
      checks,
    };
  }

  const passedCount = [
    checks.minLength,
    checks.hasUppercase,
    checks.hasLowercase,
    checks.hasNumber,
    checks.hasSpecial,
  ].filter(Boolean).length;

  let score: PasswordStrengthResult['score'] = 1;
  if (!checks.minLength) {
    score = 1;
  } else if (passedCount <= 2) {
    score = 1;
  } else if (passedCount === 3) {
    score = 2;
  } else if (passedCount === 4) {
    score = 3;
  } else {
    score = 4;
  }

  const labels: Record<PasswordStrengthResult['score'], PasswordStrengthResult['label']> = {
    0: 'Too weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Good',
    4: 'Strong',
  };

  return {
    score,
    label: labels[score],
    checks,
  };
}

export function validateRegistrationPassword(password: string): string | null {
  if (!password) {
    return 'Password is required.';
  }
  const strength = evaluatePasswordStrength(password);
  if (!strength.checks.minLength) {
    return 'Password must be at least 8 characters long.';
  }
  if (!strength.checks.hasUppercase || !strength.checks.hasLowercase) {
    return 'Password must include both uppercase and lowercase letters.';
  }
  if (!strength.checks.hasNumber) {
    return 'Password must include at least one number.';
  }
  return null;
}

export function validateLoginPassword(password: string): string | null {
  if (!password) {
    return 'Password is required.';
  }
  if (password.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  return null;
}

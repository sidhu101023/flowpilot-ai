export type AccountRole = 'user' | 'admin';

/**
 * Safe authenticated user profile. Never contains password hashes or raw credentials.
 */
export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  avatarDataUrl?: string;
  role: AccountRole;
  platformRoleId?: string;
  platformRoleName?: string;
  onboardingCompleted: boolean;
  createdAt: string;
}

/**
 * Frontend session state.
 * In Phase 2, `accessToken` will hold a short-lived JWT or coordinate with HttpOnly cookies from FastAPI.
 */
export interface AuthSession {
  user: UserProfile;
  isMockSession: boolean;
  rememberMe: boolean;
  tokenType?: 'Bearer';
  accessToken?: string;
  expiresAt?: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too weak' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  checks: {
    minLength: boolean;
    hasUppercase: boolean;
    hasLowercase: boolean;
    hasNumber: boolean;
    hasSpecial: boolean;
  };
}

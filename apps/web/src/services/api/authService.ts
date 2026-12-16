import type {
  AuthSession,
  LoginCredentials,
  RegisterPayload,
  UserProfile,
} from '@/types/auth';
import { API_CONFIG, ApiClientError, apiRequest } from './client';

/**
 * Storage keys hold ONLY non-sensitive session metadata & UI preferences.
 * Passwords or raw credentials are NEVER stored in localStorage or sessionStorage.
 */
const SESSION_STORAGE_KEY = 'flowpilot.phase1.session';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function readStoredSession(): AuthSession | null {
  try {
    const rawLocal = window.localStorage.getItem(SESSION_STORAGE_KEY);
    const rawSession = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    const raw = rawLocal ?? rawSession;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.user?.email || !parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

function persistSession(session: AuthSession | null): void {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    if (!session) return;
    const serialized = JSON.stringify(session);
    if (session.rememberMe) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, serialized);
    } else {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, serialized);
    }
  } catch {
    // Gracefully ignore storage quota issues
  }
}

export interface AuthServiceAdapter {
  getRestoredSession(): AuthSession | null;
  signIn(credentials: LoginCredentials): Promise<AuthSession>;
  register(payload: RegisterPayload): Promise<AuthSession>;
  signOut(): Promise<void>;
  updateUserProfile(patch: Partial<UserProfile>): AuthSession | null;
  requestPasswordReset(email: string): Promise<{ message: string }>;
}

/**
 * Phase 1 Mock Auth Adapter.
 * Clearly separated from the Phase 2 FastAPI JWT endpoints (`/auth/login`, `/auth/register`, `/auth/logout`).
 */
const mockAuthAdapter: AuthServiceAdapter = {
  getRestoredSession() {
    return readStoredSession();
  },

  async signIn(credentials) {
    await wait(450);

    const normalizedEmail = credentials.email.trim().toLowerCase();
    if (!normalizedEmail || !credentials.password) {
      throw new ApiClientError({
        code: 'VALIDATION_ERROR',
        message: 'Email and password are required.',
        status: 400,
      });
    }

    // Derive a friendly display name from email for returning mock session preview
    const existing = readStoredSession();
    const derivedName =
      existing && existing.user.email.toLowerCase() === normalizedEmail
        ? existing.user.fullName
        : normalizedEmail
            .split('@')[0]
            .replace(/[._-]+/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase());

    const session: AuthSession = {
      user: {
        id:
          existing && existing.user.email.toLowerCase() === normalizedEmail
            ? existing.user.id
            : `mock-usr-${Date.now().toString(36)}`,
        fullName: derivedName || 'FlowPilot User',
        email: normalizedEmail,
        role: 'user',
        onboardingCompleted:
          existing && existing.user.email.toLowerCase() === normalizedEmail
            ? existing.user.onboardingCompleted
            : true,
        createdAt: existing?.user.createdAt ?? new Date().toISOString(),
      },
      isMockSession: true,
      rememberMe: credentials.rememberMe,
    };

    persistSession(session);
    return session;
  },

  async register(payload) {
    await wait(500);

    const normalizedEmail = payload.email.trim().toLowerCase();
    const session: AuthSession = {
      user: {
        id: `mock-usr-${Date.now().toString(36)}`,
        fullName: payload.fullName.trim(),
        email: normalizedEmail,
        role: 'user',
        onboardingCompleted: false,
        createdAt: new Date().toISOString(),
      },
      isMockSession: true,
      rememberMe: true,
    };

    persistSession(session);
    return session;
  },

  async signOut() {
    await wait(150);
    persistSession(null);
  },

  updateUserProfile(patch) {
    const current = readStoredSession();
    if (!current) return null;
    const updated: AuthSession = {
      ...current,
      user: {
        ...current.user,
        ...patch,
      },
    };
    persistSession(updated);
    return updated;
  },

  async requestPasswordReset(email) {
    await wait(400);
    return {
      message: `Mock preview: If ${email.trim()} is registered, password reset instructions will be sent once FastAPI email delivery is connected in Phase 2.`,
    };
  },
};

/**
 * Phase 2 FastAPI Auth Adapter (scaffold ready for backend integration).
 */
const fastApiAuthAdapter: AuthServiceAdapter = {
  getRestoredSession: () => readStoredSession(),

  async signIn(credentials) {
    const response = await apiRequest<AuthSession>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(credentials),
    });
    persistSession(response.data);
    return response.data;
  },

  async register(payload) {
    const response = await apiRequest<AuthSession>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        full_name: payload.fullName,
        email: payload.email,
        password: payload.password,
        accepted_terms: payload.acceptedTerms,
      }),
    });
    persistSession(response.data);
    return response.data;
  },

  async signOut() {
    await apiRequest('/auth/logout', { method: 'POST' });
    persistSession(null);
  },

  updateUserProfile: mockAuthAdapter.updateUserProfile,

  async requestPasswordReset(email) {
    const response = await apiRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    return response.data;
  },
};

export const authService: AuthServiceAdapter =
  API_CONFIG.authMode === 'fastapi' ? fastApiAuthAdapter : mockAuthAdapter;

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { authService } from '@/services/api/authService';
import { clearOnboardingDraft } from '@/services/api/onboardingService';
import type {
  AuthSession,
  LoginCredentials,
  RegisterPayload,
  UserProfile,
} from '@/types/auth';

export interface AuthContextValue {
  session: AuthSession | null;
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  signIn: (credentials: LoginCredentials) => Promise<AuthSession>;
  register: (payload: RegisterPayload) => Promise<AuthSession>;
  signOut: () => Promise<void>;
  updateUserProfile: (patch: Partial<UserProfile>) => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() =>
    authService.getRestoredSession()
  );
  const [isLoading, setIsLoading] = useState(false);

  // Sync across tabs if session changes in localStorage
  useEffect(() => {
    const handleStorage = () => {
      setSession(authService.getRestoredSession());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const signIn = useCallback(async (credentials: LoginCredentials) => {
    setIsLoading(true);
    try {
      const nextSession = await authService.signIn(credentials);
      setSession(nextSession);
      return nextSession;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    setIsLoading(true);
    try {
      // Fresh onboarding state for newly registered user
      clearOnboardingDraft();
      const nextSession = await authService.register(payload);
      setSession(nextSession);
      return nextSession;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setIsLoading(true);
    try {
      await authService.signOut();
      setSession(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const updateUserProfile = useCallback((patch: Partial<UserProfile>) => {
    const updated = authService.updateUserProfile(patch);
    if (updated) {
      setSession(updated);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      isAuthenticated: Boolean(session?.user),
      isLoading,
      signIn,
      register,
      signOut,
      updateUserProfile,
    }),
    [session, isLoading, signIn, register, signOut, updateUserProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

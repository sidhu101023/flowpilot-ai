import { createInitialOnboardingData } from '@/constants/onboardingOptions';
import type { OnboardingData } from '@/types/onboarding';
import { API_CONFIG, apiRequest } from './client';

const ONBOARDING_STORAGE_KEY = 'flowpilot.phase1.onboarding';

interface StoredOnboardingState {
  currentStep: number;
  data: OnboardingData;
}

export function loadOnboardingDraft(defaultFullName = ''): StoredOnboardingState {
  try {
    const raw = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) {
      return {
        currentStep: 1,
        data: createInitialOnboardingData(defaultFullName),
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredOnboardingState>;
    const base = createInitialOnboardingData(defaultFullName);
    return {
      currentStep:
        typeof parsed.currentStep === 'number' &&
        parsed.currentStep >= 1 &&
        parsed.currentStep <= 6
          ? parsed.currentStep
          : 1,
      data: {
        ...base,
        ...(parsed.data ?? {}),
        fullName: parsed.data?.fullName || defaultFullName,
        executionPreferences: {
          ...base.executionPreferences,
          ...(parsed.data?.executionPreferences ?? {}),
        },
      },
    };
  } catch {
    return {
      currentStep: 1,
      data: createInitialOnboardingData(defaultFullName),
    };
  }
}

export function saveOnboardingDraft(state: StoredOnboardingState): void {
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // If avatarDataUrl is large and hits storage quota, retry without image data URL
    try {
      const compactState: StoredOnboardingState = {
        ...state,
        data: {
          ...state.data,
          avatarDataUrl: '',
        },
      };
      window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(compactState));
    } catch {
      // Ignore storage failure cleanly
    }
  }
}

export function clearOnboardingDraft(): void {
  try {
    window.localStorage.removeItem(ONBOARDING_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export async function submitOnboardingProfile(data: OnboardingData): Promise<OnboardingData> {
  if (API_CONFIG.authMode === 'fastapi') {
    const response = await apiRequest<OnboardingData>('/users/me/onboarding', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return response.data;
  }

  // Phase 1 mock submission latency + persistence
  await new Promise((resolve) => window.setTimeout(resolve, 350));
  saveOnboardingDraft({ currentStep: 6, data });
  return data;
}

import type { ApiError, ApiResponse, AuthMode } from '@/types/api';

/**
 * Future FastAPI HTTP client scaffold.
 * Phase 1 uses mock service adapters while preserving identical request/response contracts
 * so switching VITE_AUTH_MODE=fastapi in Phase 2 requires zero UI changes.
 */
export const API_CONFIG = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1',
  wsBaseUrl: import.meta.env.VITE_WS_BASE_URL || 'ws://localhost:8000/ws',
  authMode: (import.meta.env.VITE_AUTH_MODE as AuthMode) || 'mock',
};

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status?: number;
  public readonly details?: Record<string, string[]>;

  constructor(error: ApiError) {
    super(error.message);
    this.name = 'ApiClientError';
    this.code = error.code;
    this.status = error.status;
    this.details = error.details;
  }
}

type TokenGetter = () => string | null;

let tokenGetter: TokenGetter = () => null;

export function registerAccessTokenProvider(getter: TokenGetter): void {
  tokenGetter = getter;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const token = tokenGetter();
  const headers = new Headers(options.headers);

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_CONFIG.baseUrl}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    let parsedError: ApiError = {
      code: 'HTTP_ERROR',
      message: `Request failed with status ${response.status}`,
      status: response.status,
    };
    try {
      const payload = (await response.json()) as Partial<ApiError> & { detail?: string };
      parsedError = {
        code: payload.code || 'API_ERROR',
        message: payload.message || payload.detail || parsedError.message,
        details: payload.details,
        status: response.status,
      };
    } catch {
      // Fallback to default parsedError
    }
    throw new ApiClientError(parsedError);
  }

  const json = (await response.json()) as ApiResponse<T> | T;
  if (typeof json === 'object' && json !== null && 'data' in json) {
    return json as ApiResponse<T>;
  }
  return { data: json as T };
}

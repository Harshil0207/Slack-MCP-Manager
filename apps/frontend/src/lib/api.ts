
declare global {
  interface Window {
    desktopEnv?: {
      apiBase?: string;
    };
  }
}

/**
 * The desktop app injects the real backend URL at runtime.
 * Otherwise, use the build-time environment variable.
 */
function resolveApiBase(): string {
  if (
    typeof window !== 'undefined' &&
    window.desktopEnv?.apiBase
  ) {
    return window.desktopEnv.apiBase;
  }

  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const TOKEN_KEY = 'slack_mcp_token';

/**
 * Retrieve the stored JWT token.
 */
function getStoredToken(): string | null {
  try {
    if (typeof window === 'undefined') return null;

    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/**
 * Store or remove the JWT token.
 */
function setStoredToken(token: string | null): void {
  try {
    if (typeof window === 'undefined') return;

    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Storage unavailable; cookie authentication may still work.
  }
}

/**
 * Centralized API request handler.
 */
export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const stored = getStoredToken();
  const base = resolveApiBase();
  const url = `${base.replace(/\/+$/, '')}${path}`;

  let res: Response;

  try {
    res = await fetch(url, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(stored
          ? { Authorization: `Bearer ${stored}` }
          : {}),
        ...options.headers,
      },
    });
  } catch (err) {
    console.error('[apiFetch] Network/CORS error:', {
      url,
      error: err,
    });

    throw new ApiError(
      `Failed to fetch (${base}). Check CORS or network connection.`,
      0,
      'NETWORK_ERROR'
    );
  }

  const json = await res.json().catch(() => null);

  // Clear token after logout.
  if (path.startsWith('/api/auth/logout')) {
    setStoredToken(null);
  }
  // Save newly issued or refreshed token.
  else if (
    res.ok &&
    typeof json?.data?.token === 'string'
  ) {
    setStoredToken(json.data.token);
  }
  // Clear expired or invalid token.
  else if (res.status === 401 && stored) {
    setStoredToken(null);
  }

  // Handle API errors.
  if (!res.ok || json?.ok === false) {
    const message =
      json?.error?.message ??
      `Request failed (${res.status})`;

    const code = json?.error?.code;

    console.error('[apiFetch] API error:', {
      url,
      status: res.status,
      json,
    });

    throw new ApiError(message, res.status, code);
  }

  return (json?.data ?? json) as T;
}

/**
 * Get the configured API base URL.
 */
export function getApiBaseUrl(): string {
  return resolveApiBase();
}

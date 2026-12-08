declare global {
  interface Window {
    desktopEnv?: { apiBase?: string };
  }
}

/** The desktop app injects the real backend URL at runtime; otherwise use the build-time default. */
function resolveApiBase(): string {
  if (typeof window !== 'undefined' && window.desktopEnv?.apiBase) return window.desktopEnv.apiBase;
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string
  ) {
    super(message);
  }
}

const TOKEN_KEY = 'slack_mcp_token';

/** Cross-site cookies are blocked when the UI and API are on different domains, so the JWT is also sent as a Bearer header. */
function getStoredToken(): string | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setStoredToken(token: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable: fall back to the cookie */
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const stored = getStoredToken();
  const res = await fetch(`${resolveApiBase()}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(stored ? { Authorization: `Bearer ${stored}` } : {}),
      ...(options.headers ?? {}),
    },
  });

  const json = await res.json().catch(() => null);
  if (path.startsWith('/api/auth/logout')) setStoredToken(null);
  else if (res.ok && typeof json?.data?.token === 'string') setStoredToken(json.data.token);
  else if (res.status === 401 && stored) setStoredToken(null);
  if (!res.ok || (json && json.ok === false)) {
    throw new ApiError(
      json?.error?.message ?? `Request failed (${res.status})`,
      res.status,
      json?.error?.code
    );
  }

  return (json?.data ?? json) as T;
}

export function getApiBaseUrl(): string {
  return resolveApiBase();
}

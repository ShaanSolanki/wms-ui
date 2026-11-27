/**
 * Tiny fetch wrapper.
 *
 * - Access token lives in memory only (short-lived, 15 min).
 * - Refresh token lives in localStorage so a page reload keeps you signed in.
 *   Trade-off: readable by XSS; acceptable for this exercise, documented in DESIGN.md.
 * - A 401 triggers one refresh attempt (shared by parallel requests), then a retry.
 *   If refresh fails, the session-expired handler sends the user to /login.
 */

export const API_BASE_URL = __API_BASE_URL__.replace(/\/+$/, '');
const REFRESH_KEY = 'wms.refresh';

let accessToken: string | null = null;
let refreshInFlight: Promise<boolean> | null = null;
let onSessionExpired: (() => void) | null = null;

export class ApiError extends Error {
  status: number;
  code: string;
  fields: Record<string, string[]>;

  constructor(status: number, code: string, message: string, fields: Record<string, string[]> = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const tokens = {
  hasRefresh: () => readRefresh() !== null,
  set(access: string, refresh?: string) {
    accessToken = access;
    if (refresh) {
      try {
        localStorage.setItem(REFRESH_KEY, refresh);
      } catch {
        /* storage blocked: session lasts until reload */
      }
    }
  },
  clear() {
    accessToken = null;
    try {
      localStorage.removeItem(REFRESH_KEY);
    } catch {
      /* ignore */
    }
  },
  refreshToken: () => readRefresh(),
};

function readRefresh(): string | null {
  try {
    return localStorage.getItem(REFRESH_KEY);
  } catch {
    return null;
  }
}

export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

async function refreshAccessToken(): Promise<boolean> {
  const refresh = readRefresh();
  if (!refresh) return false;
  refreshInFlight ??= (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      });
      if (!res.ok) {
        tokens.clear();
        return false;
      }
      const data = (await res.json()) as { access: string; refresh?: string };
      tokens.set(data.access, data.refresh); // refresh tokens rotate
      return true;
    } catch {
      return false; // network problem: keep the refresh token, the next request retries
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  /** Skip the refresh-and-retry dance (login itself). */
  anonymous?: boolean;
}

/** Low-level: returns the Response so callers can read headers (ETag) and 304s. */
export async function request(path: string, options: RequestOptions = {}): Promise<Response> {
  const { method = 'GET', body, headers = {}, anonymous = false } = options;
  if (!anonymous && !accessToken && readRefresh()) await refreshAccessToken();

  const send = () =>
    fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(!anonymous && accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

  let res: Response;
  try {
    res = await send();
    if (res.status === 401 && !anonymous) {
      if (await refreshAccessToken()) {
        res = await send();
      } else {
        onSessionExpired?.();
      }
    }
  } catch {
    throw new ApiError(
      0,
      'network_error',
      'Cannot reach the server. Check your connection; the free-tier API may take up to a minute to wake up.',
    );
  }
  return res;
}

export async function toApiError(res: Response): Promise<ApiError> {
  try {
    const data = (await res.json()) as { error?: { code: string; message: string; fields?: Record<string, string[]> } };
    if (data.error) return new ApiError(res.status, data.error.code, data.error.message, data.error.fields ?? {});
  } catch {
    /* not JSON */
  }
  return new ApiError(res.status, 'http_error', `Request failed (${res.status}).`);
}

/** Parse JSON or throw ApiError with the server's message. */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const res = await request(path, options);
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

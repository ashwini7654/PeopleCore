const TOKEN_KEY = "peoplecore_access_token";
const REFRESH_KEY = "peoplecore_refresh_token";

export function getApiBaseUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_API_URL?.trim();
  return url && url.length > 0 ? url.replace(/\/+$/, "") : null;
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthTokens(accessToken: string, refreshToken?: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TOKEN_KEY, accessToken);
    if (refreshToken) {
      window.localStorage.setItem(REFRESH_KEY, refreshToken);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearAuthTokens(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(REFRESH_KEY);
  } catch {
    // Ignore storage errors
  }
}

interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  error: { code: string; message: string } | null;
}

/**
 * Performs a request against the Express API when NEXT_PUBLIC_API_URL is set.
 * Returns null if the API is not configured or unreachable (allowing safe fallback in unit tests).
 */
export async function tryApiRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<{ ok: true; data: T } | { ok: false; unreachable: boolean; message?: string }> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl || typeof fetch === "undefined") {
    return { ok: false, unreachable: true };
  }

  const token = getAccessToken();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
      signal: init.signal ?? AbortSignal.timeout(4000),
    });
    const json = (await res.json()) as ApiEnvelope<T>;
    if (!res.ok || !json.success || json.data === null) {
      return {
        ok: false,
        unreachable: false,
        message: json.error?.message || `HTTP ${res.status}`,
      };
    }
    return { ok: true, data: json.data };
  } catch {
    return { ok: false, unreachable: true };
  }
}

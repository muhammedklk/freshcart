import { API_CONFIG, resolveApiUrl } from '../config/api.js';

const ACCESS_TOKEN_KEY = 'freshcart-access-token';
let inMemoryToken = '';
let refreshPromise = null;

export function setAccessToken(token) {
  inMemoryToken = token || '';
  try {
    if (inMemoryToken) sessionStorage.setItem(ACCESS_TOKEN_KEY, inMemoryToken);
    else sessionStorage.removeItem(ACCESS_TOKEN_KEY);
  } catch {
    // Ignore sessionStorage restriction
  }
}

export function getAccessToken() {
  if (inMemoryToken) return inMemoryToken;
  try {
    return sessionStorage.getItem(ACCESS_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export class ApiError extends Error {
  constructor(message, status = 500, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export function unwrapEnvelope(payload) {
  if (payload && typeof payload === 'object' && 'success' in payload && 'data' in payload) {
    return payload.data;
  }
  return payload;
}

export async function tryRefreshSession() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(resolveApiUrl(API_CONFIG.endpoints.auth.refresh, API_CONFIG.baseUrl), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) return false;
      const body = await res.json();
      const data = unwrapEnvelope(body);
      if (data?.accessToken) {
        setAccessToken(data.accessToken);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function ensureAccessToken() {
  const existing = getAccessToken();
  if (existing) return existing;
  await tryRefreshSession();
  return getAccessToken();
}

/**
 * Fetch wrapper supporting backend standard JSON envelopes, JWT access tokens, HTTP-only refresh cookies, and automatic single-flight token refresh.
 */
export async function apiRequest(path, options = {}, { rawEnvelope = false, _retried = false } = {}) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), API_CONFIG.timeoutMs);

  const token = getAccessToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  try {
    const response = await fetch(resolveApiUrl(path, API_CONFIG.baseUrl), {
      credentials: 'include',
      ...options,
      headers: {
        ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
      },
      signal: options.signal || controller.signal,
    });

    const isAuthRoute = path.includes('/auth/login') || path.includes('/auth/register') || path.includes('/auth/refresh');
    if (response.status === 401 && !_retried && !isAuthRoute) {
      const refreshed = await tryRefreshSession();
      if (refreshed) {
        window.clearTimeout(timer);
        return apiRequest(path, options, { rawEnvelope, _retried: true });
      }
      setAccessToken('');
    }

    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json() : await response.text();

    if (!response.ok) {
      throw new ApiError(payload?.message || `Request failed (${response.status})`, response.status, payload);
    }

    if (!contentType.includes('application/json') && typeof payload === 'string' && payload.trim().startsWith('<')) {
      throw new ApiError('API route returned HTML instead of JSON. Check the backend server or Vercel /api rewrite.', 502);
    }

    return rawEnvelope ? payload : unwrapEnvelope(payload);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(error.name === 'AbortError' ? 'Request timed out' : error.message || 'Network error', 0);
  } finally {
    window.clearTimeout(timer);
  }
}

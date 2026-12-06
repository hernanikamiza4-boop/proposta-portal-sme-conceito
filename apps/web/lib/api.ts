import { useAuthStore, type SessionUser } from './auth-store';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
type SessionResponse = { accessToken: string; user: SessionUser };
let refreshPromise: Promise<string | null> | null = null;
let restorePromise: Promise<void> | null = null;

function createHeaders(init: RequestInit, token: string | null): Headers {
  const headers = new Headers(init.headers);
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
  if (init.body && !isFormData && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return headers;
}

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const response = await fetch(`${API_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Refresh session expired');
        const session = await response.json() as SessionResponse;
        useAuthStore.getState().setSession(session);
        return session.accessToken;
      } catch {
        useAuthStore.getState().clearSession();
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

export function restoreSession(): Promise<void> {
  if (!restorePromise) {
    restorePromise = (async () => {
      try {
        const renewedToken = await refreshAccessToken();
        if (!renewedToken) useAuthStore.getState().clearSession();
      } finally {
        useAuthStore.getState().setHasHydrated(true);
        restorePromise = null;
      }
    })();
  }
  return restorePromise;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = useAuthStore.getState().accessToken;
  let response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: createHeaders(init, token),
    credentials: 'include',
    cache: 'no-store',
  });

  const noRefreshPaths = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout', '/auth/forgot-password', '/auth/reset-password'];
  if (response.status === 401 && !noRefreshPaths.includes(path)) {
    const renewedToken = await refreshAccessToken();
    if (renewedToken) {
      response = await fetch(`${API_URL}${path}`, {
        ...init,
        headers: createHeaders(init, renewedToken),
        credentials: 'include',
        cache: 'no-store',
      });
    }
  }

  const body = await response.json().catch(() => null) as { message?: string | string[] } | null;
  if (!response.ok) {
    const message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
    throw new Error(message || 'Não foi possível concluir o pedido.');
  }
  return body as T;
}

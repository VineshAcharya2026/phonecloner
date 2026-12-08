const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
};

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("pc_access_token");
}

export function setSession(accessToken: string, refreshToken?: string, user?: AuthUser) {
  localStorage.setItem("pc_access_token", accessToken);
  if (refreshToken) localStorage.setItem("pc_refresh_token", refreshToken);
  if (user) localStorage.setItem("pc_user", JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem("pc_access_token");
  localStorage.removeItem("pc_refresh_token");
  localStorage.removeItem("pc_user");
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("pc_user");
  return raw ? (JSON.parse(raw) as AuthUser) : null;
}

export function getAccessToken() {
  return getToken();
}

export async function api<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json");
  if (options.auth !== false) {
    const token = getToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const WS_URL = (process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:4000/ws");

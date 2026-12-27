import AsyncStorage from "@react-native-async-storage/async-storage";

import type { ApiEnvelope } from "../types";

const STORAGE_EMAIL_KEY = "nf.mobile.email";
const STORAGE_API_URL_KEY = "nf.mobile.api_url";

export const DEFAULT_TUNNEL_API_URL =
  process.env.EXPO_PUBLIC_API_URL || "http://192.168.88.3:8001/api/v1";

export function defaultApiBaseUrl(): string {
  return DEFAULT_TUNNEL_API_URL;
}

let cachedBaseUrl: string = defaultApiBaseUrl();
let cachedEmail: string | null = null;

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function loadSessionConfig(): Promise<{ apiUrl: string; email: string | null }> {
  const savedEmail = await AsyncStorage.getItem(STORAGE_EMAIL_KEY);
  cachedBaseUrl = defaultApiBaseUrl().replace(/\/+$/, "");
  cachedEmail = savedEmail?.trim() || null;
  await AsyncStorage.removeItem(STORAGE_API_URL_KEY).catch(() => undefined);
  return { apiUrl: cachedBaseUrl, email: cachedEmail };
}

export async function saveApiBaseUrl(url: string): Promise<string> {
  const cleaned = url.trim().replace(/\/+$/, "") || defaultApiBaseUrl();
  cachedBaseUrl = cleaned;
  await AsyncStorage.setItem(STORAGE_API_URL_KEY, cleaned);
  return cleaned;
}

export function getApiBaseUrl(): string {
  return cachedBaseUrl;
}

export async function saveSessionEmail(email: string | null): Promise<void> {
  cachedEmail = email ? email.trim().toLowerCase() : null;
  if (cachedEmail) {
    await AsyncStorage.setItem(STORAGE_EMAIL_KEY, cachedEmail);
  } else {
    await AsyncStorage.removeItem(STORAGE_EMAIL_KEY);
  }
}

export function getSessionEmail(): string | null {
  return cachedEmail;
}

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  const origin = cachedBaseUrl.replace(/\/api\/v1\/?$/, "").replace(/\/+$/, "");
  return `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const base = cachedBaseUrl.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${base}${cleanPath}`;

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  const token = cachedEmail ? `dev:${cachedEmail}` : null;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: formData,
  });

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await res.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    throw new ApiError(
      payload?.message || `Upload failed (${res.status})`,
      res.status,
      payload?.code,
    );
  }

  if (payload && typeof payload === "object" && "data" in payload) {
    return payload.data;
  }
  return payload as unknown as T;
}

export async function apiRequest<T>(
  path: string,
  options?: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    params?: Record<string, string | number | undefined | null>;
    body?: unknown;
    tokenOverride?: string;
  },
): Promise<T> {
  const base = cachedBaseUrl.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  let url = `${base}${cleanPath}`;

  if (options?.params) {
    const qs = Object.entries(options.params)
      .filter(([, v]) => v !== undefined && v !== null && String(v) !== "")
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join("&");
    if (qs) url += `?${qs}`;
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  const token = options?.tokenOverride ?? (cachedEmail ? `dev:${cachedEmail}` : null);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    method: options?.method ?? "GET",
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await res.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    throw new ApiError(
      payload?.message || `Request failed (${res.status})`,
      res.status,
      payload?.code,
    );
  }

  if (payload && typeof payload === "object" && "data" in payload) {
    return payload.data;
  }
  return payload as unknown as T;
}

export const api = {
  get: <T,>(
    path: string,
    params?: Record<string, string | number | undefined | null>,
    tokenOverride?: string,
  ) => apiRequest<T>(path, { method: "GET", params, tokenOverride }),
  post: <T,>(path: string, body?: unknown, tokenOverride?: string) =>
    apiRequest<T>(path, { method: "POST", body, tokenOverride }),
  put: <T,>(path: string, body?: unknown, tokenOverride?: string) =>
    apiRequest<T>(path, { method: "PUT", body, tokenOverride }),
  patch: <T,>(path: string, body?: unknown, tokenOverride?: string) =>
    apiRequest<T>(path, { method: "PATCH", body, tokenOverride }),
  delete: <T,>(path: string, tokenOverride?: string) =>
    apiRequest<T>(path, { method: "DELETE", tokenOverride }),
};

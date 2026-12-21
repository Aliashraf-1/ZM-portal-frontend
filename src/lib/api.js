export const AUTH_SESSION_KEY = "zd_auth";
const API_ROOT = "/api";

function readSession() {
  if (typeof window === "undefined") return null;
  try {
    const value = JSON.parse(window.localStorage.getItem(AUTH_SESSION_KEY) || "null");
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

export function getStoredSession() {
  return readSession();
}

export function getApiToken() {
  return readSession()?.token || "";
}

export function saveAuthSession(session) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
  window.dispatchEvent(new CustomEvent("zd:auth-change"));
}

export function clearAuthSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(AUTH_SESSION_KEY);
  window.dispatchEvent(new CustomEvent("zd:auth-change"));
}

export async function apiRequest(path, options = {}) {
  const {
    method = "GET",
    body,
    auth = true,
    headers: extraHeaders = {},
    ...fetchOptions
  } = options;
  const headers = { Accept: "application/json", ...extraHeaders };
  const token = typeof auth === "string" ? auth : (auth ? getApiToken() : "");
  if (token) headers.Authorization = `Bearer ${token}`;

  let requestBody = body;
  if (body !== undefined && typeof FormData !== "undefined" && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    requestBody = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_ROOT}/${String(path).replace(/^\/+/, "")}`, {
      method,
      headers,
      body: requestBody,
      credentials: "same-origin",
      cache: "no-store",
      ...fetchOptions,
    });
  } catch {
    const error = new Error("The Laravel API could not be reached. Start the backend and check LARAVEL_API_ORIGIN.");
    error.status = 0;
    throw error;
  }

  const raw = await response.text();
  let payload = null;
  if (raw) {
    try { payload = JSON.parse(raw); } catch { payload = { message: raw }; }
  }
  if (!response.ok) {
    const validationMessage = payload?.errors ? Object.values(payload.errors).flat()[0] : null;
    const error = new Error(validationMessage || payload?.message || `Request failed (${response.status}).`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

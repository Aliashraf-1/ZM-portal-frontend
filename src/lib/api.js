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
    timeoutMs = 30000,
    signal,
    moduleReadRecovery = false,
    uploadTransport = false,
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

  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort, { once: true });
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response;
  let raw;
  const normalizedPath = String(path).replace(/^\/+/, "");
  const recoveryEligible = !uploadTransport && moduleReadRecovery && method.toUpperCase() === "GET" && Boolean(token);
  const url = uploadTransport ? `/portal-upload?path=${encodeURIComponent(normalizedPath)}` : `${API_ROOT}/${normalizedPath}`;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: requestBody,
      credentials: "same-origin",
      cache: "no-store",
      ...fetchOptions,
      signal: controller.signal,
    });
    raw = await response.text();
    let parsed = null;
    try { parsed = JSON.parse(raw); } catch { /* Classified below. */ }
    const malformed = parsed === null || typeof parsed !== "object" || Array.isArray(parsed);
    // Recover only opted-in authenticated module reads; never replay writes or bypass auth/locks.
    if (recoveryEligible && malformed && (response.ok || response.status >= 500)) {
      response = await fetch(`/portal-module-data?path=${encodeURIComponent(normalizedPath)}`, {
        method: "GET", headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        credentials: "same-origin", cache: "no-store", signal: controller.signal,
      });
      raw = await response.text();
    }
  } catch (cause) {
    if (signal?.aborted) throw cause;
    const error = new Error(timedOut
      ? "The request took too long. Please check your connection and try again."
      : "The service could not be reached. Please check your connection and try again.");
    error.status = 0;
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }

  let payload = null;
  if (raw) {
    try { payload = JSON.parse(raw); } catch { /* Never show a proxy's HTML error page as a form message. */ }
  }
  if (uploadTransport && response.status === 404 && (!payload || typeof payload.message !== "string" || response.headers.get("X-ZD-Upload-Transport") !== "relay-v1")) {
    const error = new Error("The upload transport is not available. Do not start a new upload until the saved reference has been checked.");
    error.status = 502;
    throw error;
  }
  if (!response.ok) {
    const validationMessage = payload?.errors && typeof payload.errors === "object"
      ? Object.values(payload.errors).flat().find((value) => typeof value === "string")
      : null;
    const message = typeof payload?.message === "string" ? payload.message : null;
    const fallback = response.status === 401
      ? "Your session has expired. Please sign in again."
      : response.status === 413
        ? "This file is larger than the server allows. Please use a smaller file."
        : response.status >= 500
          ? "The service is temporarily unavailable. Please try again shortly."
          : `The request could not be completed (${response.status}).`;
    const error = new Error(validationMessage || message || fallback);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  if (response.status !== 204 && (payload === null || typeof payload !== "object" || Array.isArray(payload))) {
    const error = new Error(uploadTransport ? "The upload transport returned an unexpected response (HTTP " + response.status + "). Check the saved upload before resuming." : "The service returned an unexpected response. Please try again shortly.");
    error.status = 502;
    error.httpStatus = response.status;
    error.responseKind = !raw ? "empty" : /^\s*</.test(raw) ? "html" : "invalid-json";
    throw error;
  }
  return payload;
}

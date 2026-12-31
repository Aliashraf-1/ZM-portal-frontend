// Only these authenticated, read-only module endpoints may use the recovery transport.
// Never accept a URL, arbitrary API path, redirect or mutation from the browser.
export function canonicalModuleReadPath(path) {
  if (typeof path !== "string") return null;
  if (path === "admin/training-modules" || path === "training/courses") return path;
  const admin = /^admin\/training-modules\/([0-9]{1,20})(?:\/(resources|test))?$/.exec(path);
  if (admin) return "admin/training-modules/" + admin[1] + (admin[2] ? "/" + admin[2] : "");
  const course = /^(training\/courses|admin\/courses)\/([^/]{1,1440})$/.exec(path);
  if (!course) return null;
  try {
    const slug = decodeURIComponent(course[2]);
    if (!/^[\p{L}\p{M}\p{N}_-]{1,120}$/u.test(slug)) return null;
    return course[1] + "/" + encodeURIComponent(slug);
  } catch {
    return null;
  }
}

function reply(payload, status) {
  return Response.json(payload, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Authorization" },
  });
}

export async function proxyModuleRead(request, {
  fetcher = fetch,
  origin = process.env.LARAVEL_API_ORIGIN || "https://api.zameendost.online",
} = {}) {
  const path = canonicalModuleReadPath(new URL(request.url).searchParams.get("path"));
  if (!path) return reply({ message: "This module request is not supported." }, 400);
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^Bearer [^\s]+$/i.test(authorization)) {
    return reply({ message: "Your session has expired. Please sign in again." }, 401);
  }

  let target;
  try {
    const base = new URL(origin);
    if (!["https:", "http:"].includes(base.protocol) || base.username || base.password
      || base.pathname !== "/" || base.search || base.hash) {
      throw new Error("Invalid backend origin");
    }
    target = new URL("/api/" + path, base);
  } catch {
    return reply({ message: "The module API origin is not configured correctly." }, 502);
  }

  let upstream;
  let data;
  try {
    upstream = await fetcher(target, {
      method: "GET",
      headers: { Accept: "application/json", Authorization: authorization },
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(20000)]),
    });
    if (upstream.status >= 300 && upstream.status < 400) {
      return reply({ message: "The module API redirected unexpectedly. Check the backend routing." }, 502);
    }
    try { data = await upstream.json(); } catch { data = null; }
  } catch {
    return reply({ message: "The module API could not be reached. Please retry." }, 503);
  }
  const object = data !== null && typeof data === "object" && !Array.isArray(data);
  if (!upstream.ok) {
    if (upstream.status >= 400 && upstream.status < 500) {
      const fallback = upstream.status === 401 ? "Your session has expired. Please sign in again."
        : "The module API rejected this request (" + upstream.status + ").";
      return reply({ message: object && [401, 403, 404, 422, 429].includes(upstream.status) && typeof data.message === "string" ? data.message.slice(0, 300) : fallback }, upstream.status);
    }
    return reply({ message: "The module API is temporarily unavailable (HTTP " + upstream.status + ")." }, 502);
  }
  if (!object) {
    return reply({ message: "The backend returned non-JSON or incomplete module data (HTTP " + upstream.status + "). Check the backend routing." }, 502);
  }
  return reply(data, 200);
}

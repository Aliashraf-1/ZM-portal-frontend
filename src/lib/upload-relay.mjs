// Deliberately separate uploads from the catch-all Next.js rewrite.
// This relay never creates files or database records itself and never retries writes.
const UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
const MAX_BODY = 9 * 1024 * 1024;
const idPattern = new RegExp("^" + UUID + "$");
const receiptPattern = new RegExp("^admin/training-modules/[0-9]{1,20}/uploads/" + UUID + "$");
const checkpointPattern = new RegExp("^admin/uploads/" + UUID + "/chunks/[0-9]{1,3}$");
const directPattern = /^admin\/training-modules\/[0-9]{1,20}\/resources\/upload$/;

export function uploadTarget(raw, method) {
  if (typeof raw !== "string" || raw.length > 500) return null;
  const split = raw.indexOf("?");
  const path = split < 0 ? raw : raw.slice(0, split);
  const query = split < 0 ? "" : raw.slice(split + 1);
  if (method === "POST" && !query && split < 0) {
    if (directPattern.test(path) || path === "admin/uploads/chunk") return { path, kind: "multipart" };
    if (path === "admin/uploads/complete") return { path, kind: "complete" };
  }
  if (method === "GET" && split < 0 && receiptPattern.test(path)) return { path, kind: "receipt" };
  if (method === "GET" && checkpointPattern.test(path)) {
    const params = new URLSearchParams(query);
    const keys = [...params.keys()];
    if (keys.length !== 3 || new Set(keys).size !== 3 || !keys.every(k => ["total_chunks","chunk_bytes","sha256"].includes(k))) return null;
    if (!/^\d{1,3}$/.test(params.get("total_chunks") || "") || Number(params.get("total_chunks")) < 1 || Number(params.get("total_chunks")) > 512
      || !/^\d{1,8}$/.test(params.get("chunk_bytes") || "") || Number(params.get("chunk_bytes")) < 1 || Number(params.get("chunk_bytes")) > 10485760
      || !/^[a-f0-9]{64}$/.test(params.get("sha256") || "") || Number(path.split("/").pop()) >= Number(params.get("total_chunks"))) return null;
    return { path: path + "?" + params.toString(), kind: "checkpoint" };
  }
  return null;
}

function reply(payload, status, requestId, retryAfter) {
  const headers = { "Cache-Control": "private, no-store", Vary: "Authorization", "X-ZD-Upload-Transport": "relay-v1" };
  if (requestId) headers["X-Request-ID"] = requestId;
  if (retryAfter && /^\d{1,5}$/.test(retryAfter)) headers["Retry-After"] = retryAfter;
  return Response.json(payload, { status, headers });
}

async function readBounded(request, limit) {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) { await reader.cancel(); throw Object.assign(new Error("Body limit"), { status: 413 }); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}

export async function relayUpload(request, { fetcher = fetch, origin = process.env.LARAVEL_API_ORIGIN || "https://api.zameendost.online" } = {}) {
  const supplied = request.headers.get("x-request-id");
  const requestId = supplied && idPattern.test(supplied) ? supplied : null;
  const fail = (message, status, details = {}) => reply({ message, ...details }, status, requestId);
  const query = new URL(request.url).searchParams;
  if ([...query.keys()].length !== 1 || !query.has("path")) return fail("This upload route requires a supported operation.", 400);
  const operation = uploadTarget(query.get("path"), request.method);
  if (!operation) return fail("This upload operation is not supported.", 400);
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^Bearer [^\s]+$/i.test(authorization)) return fail("Your session has expired. Please sign in again.", 401);
  let target;
  try {
    const base = new URL(origin);
    if (!["https:", "http:"].includes(base.protocol) || base.username || base.password || base.pathname !== "/" || base.search || base.hash) throw Error("Invalid origin");
    target = new URL("/api/" + operation.path, base);
  } catch { return fail("The upload backend origin is not configured correctly.", 502); }

  const headers = { Accept: "application/json", Authorization: authorization };
  if (requestId) headers["X-Request-ID"] = requestId;
  let body;
  if (request.method === "POST") {
    const type = request.headers.get("content-type") || "";
    const valid = operation.kind === "multipart"
      ? /^multipart\/form-data\s*;\s*boundary=(?:"[^"\r\n]+"|[^;\s\r\n]+)$/i.test(type)
      : /^application\/json(?:\s*;.*)?$/i.test(type);
    if (!valid) return fail("The upload request has an unsupported content type.", 415);
    const limit = operation.kind === "multipart" ? MAX_BODY : 32768;
    const length = request.headers.get("content-length");
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > limit)) return fail("The upload part is larger than this server allows.", 413);
    try { body = await readBounded(request, limit); }
    catch (error) { return fail(error.status === 413 ? "The upload part is larger than this server allows." : "The upload request body was interrupted.", error.status === 413 ? 413 : 400); }
    if (!body.byteLength || (length !== null && body.byteLength !== Number(length))) return fail("The upload part arrived incomplete. Resume the same upload.", 400);
    headers["Content-Type"] = type;
  }

  let upstream, payload;
  try {
    const timeout = operation.kind === "complete" ? 285000 : request.method === "GET" ? 12000 : 110000;
    upstream = await fetcher(target, { method: request.method, headers, ...(body ? { body } : {}), cache: "no-store", redirect: "manual", signal: AbortSignal.any([request.signal, AbortSignal.timeout(timeout)]) });
    if (upstream.status >= 300 && upstream.status < 400) return fail("The Laravel upload endpoint redirected instead of returning an API response. Check backend routing.", 502, { upstream_status: upstream.status });
    try { payload = await upstream.json(); } catch { payload = null; }
  } catch { return fail("The Laravel upload service could not be reached or timed out. Check the saved upload before resuming.", 503); }
  const object = payload && typeof payload === "object" && !Array.isArray(payload);
  if (upstream.status >= 500) return fail("The Laravel upload service returned HTTP " + upstream.status + ". Check the upload reference in the backend logs.", 502, { upstream_status: upstream.status });
  if (!upstream.ok) {
    if (!object && upstream.status === 404) return fail("The upload backend returned a non-JSON not-found page; the saved upload could not be checked.", 502, { upstream_status: 404 });
    if (operation.kind === "receipt" && upstream.status === 404 && payload?.message !== "No completed upload was found for this reference.") return fail("The backend could not verify this upload reference. Keep the original reference; do not start another upload.", 502, { upstream_status: 404 });
    const fallback = upstream.status === 401 ? "Your session has expired. Please sign in again."
      : upstream.status === 413 ? "The upload part exceeds the backend hosting limit."
      : "The upload backend rejected the request (HTTP " + upstream.status + ").";
    const message = object && typeof payload.message === "string" && [400,401,403,404,409,413,422,429].includes(upstream.status) ? payload.message.slice(0,400) : fallback;
    const errors = object && upstream.status === 422 && payload.errors && typeof payload.errors === "object" ? { errors: payload.errors } : {};
    return reply({ message, ...errors }, upstream.status, requestId, upstream.headers.get("retry-after"));
  }
  if (!object || (operation.kind === "multipart" && operation.path === "admin/uploads/chunk" && payload.stored !== true)
      || (operation.kind === "checkpoint" && typeof payload.stored !== "boolean")
      || ((operation.kind === "complete" || operation.kind === "receipt" || directPattern.test(operation.path)) && !payload.resource?.id)) {
    return fail("The Laravel upload endpoint returned an unexpected response (HTTP " + upstream.status + "). Check the saved upload before resuming.", 502, { upstream_status: upstream.status });
  }
  return reply(payload, upstream.status, requestId);
}

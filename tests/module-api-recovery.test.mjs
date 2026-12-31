import test from "node:test";
import assert from "node:assert/strict";
import { canonicalModuleReadPath, proxyModuleRead } from "../src/lib/module-read.mjs";
import { readFile } from "node:fs/promises";
// The client has no imports; loading it as ESM also supports older Node 20 releases.
const clientSource = await readFile(new URL("../src/lib/api.js", import.meta.url), "utf8");
const { apiRequest } = await import("data:text/javascript;base64," + Buffer.from(clientSource).toString("base64"));

const url = "https://portal.example/portal-module-data?path=";
const request = (path, token = "test-token") => new Request(url + encodeURIComponent(path), {
  headers: token ? { Authorization: "Bearer " + token } : {},
});
const origin = "https://backend.example";
test("only module detail, resource and test reads are allowed", () => {
  for (const path of ["admin/training-modules", "training/courses", "training/courses/sales", "admin/courses/old-slug", "admin/training-modules/42", "admin/training-modules/42/resources", "admin/training-modules/42/test"]) assert.equal(canonicalModuleReadPath(path), path);
  for (const path of ["auth/me", "admin/users", "https://evil.example", "training/courses/..", "training/courses/%2Fadmin", "admin/training-modules/42/test/generate", "admin/training-modules/42?foo=1"]) assert.equal(canonicalModuleReadPath(path), null);
});
test("recovery forwards the same bearer token and returns uncached JSON", async () => {
  const result = await proxyModuleRead(request("training/courses/sales"), { origin, fetcher: async (target, options) => {
    assert.equal(String(target), origin + "/api/training/courses/sales");
    assert.equal(options.headers.Authorization, "Bearer test-token");
    assert.equal(options.redirect, "manual");
    assert.equal(options.method, "GET");
    return Response.json({ course: { id: 1 } });
  } });
  assert.equal(result.status, 200);
  assert.match(result.headers.get("cache-control"), /no-store/);
  assert.deepEqual(await result.json(), { course: { id: 1 } });
});
test("authentication and locked modules are not bypassed", async () => {
  const absent = await proxyModuleRead(request("training/courses/sales", ""), { origin, fetcher: () => assert.fail("must not fetch") });
  assert.equal(absent.status, 401);
  const denied = await proxyModuleRead(request("training/courses/sales"), { origin, fetcher: async () => Response.json({ message: "Locked" }, { status: 403 }) });
  assert.equal(denied.status, 403);
  assert.equal((await denied.json()).message, "Locked");
});
test("HTML, empty, scalar, arrays and redirects produce JSON errors without leaking the raw body", async () => {
  for (const upstream of [new Response("<html>private</html>"), new Response(""), Response.json(123), Response.json([]), new Response(null, {status:302,headers:{Location:"https://evil.example"}})]) {
    const result = await proxyModuleRead(request("training/courses/sales"), { origin, fetcher: async () => upstream });
    assert.equal(result.status, 502);
    assert.doesNotMatch(JSON.stringify(await result.json()), /private|evil.example/);
  }
});
test("opted-in GET recovers once, writes and permission errors never replay", async () => {
  const original = globalThis.fetch;
  try {
    let calls = [];
    globalThis.fetch = async (path) => {
      calls.push(path);
      return calls.length === 1 ? new Response("<html>fallback</html>") : Response.json({ course: { id: 2 } });
    };
    assert.deepEqual(await apiRequest("training/courses/sales", { auth: "test-token", moduleReadRecovery: true }), { course: { id: 2 } });
    assert.equal(calls.length, 2);
    assert.match(calls[1], /^\/portal-module-data\?path=/);
    calls = [];
    await assert.rejects(apiRequest("training/courses/sales", { auth: "test-token", method: "POST", moduleReadRecovery: true }));
    assert.equal(calls.length, 1);
    calls = [];
    globalThis.fetch = async (path) => { calls.push(path); return Response.json({ message: "Locked" }, { status: 403 }); };
    await assert.rejects(apiRequest("training/courses/sales", { auth: "test-token", moduleReadRecovery: true }), { status: 403 });
    assert.equal(calls.length, 1);
  } finally { globalThis.fetch = original; }
});

test("module list recovers from an unexpected HTML response without inventing an empty list", async () => {
  const original = globalThis.fetch;
  try {
    const calls = [];
    globalThis.fetch = async (path) => {
      calls.push(path);
      return calls.length === 1 ? new Response("<html>unexpected</html>") : Response.json({ modules: [{ id: 4 }] });
    };
    const result = await apiRequest("admin/training-modules", { auth: "test-token", moduleReadRecovery: true });
    assert.deepEqual(result, { modules: [{ id: 4 }] });
    assert.equal(calls.length, 2);
    assert.match(calls[1], /portal-module-data/);
  } finally { globalThis.fetch = original; }
});

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { afterEach, test } from 'node:test';

const source = await readFile(new URL('../src/lib/api.js', import.meta.url), 'utf8');
const { apiRequest } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

test('proxy HTML errors remain a short user-facing service error', async () => {
  globalThis.fetch = async () => new Response('<html><body>Private server trace</body></html>', { status: 502 });
  await assert.rejects(apiRequest('training/courses', { auth: false }), (error) =>
    error.status === 502 && /temporarily unavailable/.test(error.message) && !/html|trace/.test(error.message));
});

test('validation messages retain the original field error', async () => {
  globalThis.fetch = async () => Response.json({ message: 'Invalid data', errors: { name: ['This role already exists.'] } }, { status: 422 });
  await assert.rejects(apiRequest('admin/roles', { method: 'POST', body: { name: 'Sales' }, auth: false }),
    (error) => error.status === 422 && error.message === 'This role already exists.');
});

test('a successful HTML login redirect is rejected before it can crash a list', async () => {
  globalThis.fetch = async () => new Response('<html>Login</html>', { status: 200 });
  await assert.rejects(apiRequest('admin/roles', { auth: false }), (error) => error.status === 502);
});

test('JSON request body and successful JSON response are preserved', async () => {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/training/tests/7/submit');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { answers: { 27: '0' } });
    assert.equal(options.headers.Accept, 'application/json');
    return Response.json({ score: 100, passed: true });
  };
  assert.deepEqual(await apiRequest('training/tests/7/submit', { method: 'POST', auth: false, body: { answers: { 27: '0' } } }), { score: 100, passed: true });
});

test('a stalled request times out without retrying a submission', async () => {
  let calls = 0;
  globalThis.fetch = async (_url, { signal }) => {
    calls += 1;
    return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }));
  };
  await assert.rejects(apiRequest('training/tests/7/submit', { method: 'POST', auth: false, timeoutMs: 10 }), /took too long/);
  assert.equal(calls, 1);
});

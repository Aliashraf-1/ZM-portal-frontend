import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { afterEach, test } from 'node:test';
import { transform } from 'esbuild';

const originalXHR = globalThis.XMLHttpRequest;
const source = await readFile(new URL('../src/lib/content.js', import.meta.url), 'utf8');
const { code } = await transform(source, { format: 'cjs', target: 'es2022', sourcefile: 'content-under-test.js' });
afterEach(() => { globalThis.XMLHttpRequest = originalXHR; });

function setup({ respond, complete, lookup } = {}) {
  let token = 'upload-owner-token';
  const requests = [];
  const completions = [];
  class FakeXHR {
    upload = {};
    headers = {};
    timeout = 0;
    open(method, url) { this.method = method; this.url = url; }
    setRequestHeader(name, value) { this.headers[name] = value; }
    send(body) {
      this.body = body;
      requests.push(this);
      queueMicrotask(() => respond(this, requests.length));
    }
    finish(status, body) {
      this.status = status;
      this.responseText = typeof body === 'string' ? body : JSON.stringify(body);
      this.onload();
    }
  }
  globalThis.XMLHttpRequest = FakeXHR;
  const api = {
    getApiToken: () => token,
    apiRequest: async (path, options) => {
      completions.push({ path, options });
      if (options.method === 'GET') {
        if (lookup) return lookup(path, options);
        throw Object.assign(new Error('Receipt unavailable'), { status: 404 });
      }
      return complete ? complete(path, options) : { resource: { id: 91, title: 'Uploaded document' } };
    },
  };
  const compiledModule = { exports: {} };
  new Function('require', 'module', 'exports', code + '\n//# sourceURL=content-under-test.js')(
    (name) => { assert.equal(name, '@/lib/api'); return api; }, compiledModule, compiledModule.exports,
  );
  return { ...compiledModule.exports, requests, completions, changeSession: () => { token = 'different-user-token'; } };
}

function file(size = 200) {
  return new File([new Uint8Array(size)], 'lesson.pdf', { type: 'application/pdf' });
}

test('a 200 HTML upload response is rejected before reporting completion', async () => {
  const progress = [];
  const client = setup({ respond: (xhr) => xhr.finish(200, '<html>Sign in</html>') });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 1, file: file(), type: 'pdf', onProgress: (value) => progress.push(value) }),
    (error) => error.status === 502 && /unexpected.*upload response/i.test(error.message));
  assert.equal(progress.includes(100), false);
  assert.equal(client.requests.length, 1);
});

test('a host upload size limit has a clear error without leaking its HTML page', async () => {
  const client = setup({ respond: (xhr) => xhr.finish(413, '<html>Private nginx limit details</html>') });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 1, file: file(), type: 'pdf' }),
    (error) => error.status === 413 && /larger than the server allows/.test(error.message) && !/html|nginx/.test(error.message));
});

test('upload timeout rejects once and does not automatically retry a POST', async () => {
  const client = setup({ respond: (xhr) => (xhr.ontimeout || xhr.onerror)() });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 1, file: file(), type: 'pdf' }), /took too long/);
  assert.ok(client.requests[0].timeout > 0 && client.requests[0].timeout <= 300000);
  assert.equal(client.requests.length, 1);
  assert.equal(client.completions.filter(({ options }) => options.method === 'POST').length, 0);
  assert.equal(client.completions.filter(({ options }) => options.method === 'GET').length, 1);
});

test('an aborted upload rejects instead of leaving the form pending', async () => {
  const client = setup({ respond: (xhr) => (xhr.onabort || xhr.onerror)() });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 1, file: file(), type: 'pdf' }), /cancelled/i);
  assert.equal(client.requests.length, 1);
});

test('a session switch stops later chunks and prevents finalization as another account', async () => {
  let client;
  client = setup({ respond: (xhr) => {
    client.changeSession();
    xhr.finish(200, { stored: true, upload_id: xhr.body.get('upload_id'), chunk_index: Number(xhr.body.get('chunk_index')) });
  } });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 1, file: file(9 * 1024 * 1024), type: 'pdf' }), /sign-in changed/i);
  assert.equal(client.requests.length, 1);
  assert.equal(client.completions.length, 0);
  assert.equal(client.requests[0].headers.Authorization, 'Bearer upload-owner-token');
});

test('a chunk without a stored acknowledgement is not finalized', async () => {
  const client = setup({ respond: (xhr) => xhr.finish(200, { message: 'The upload was not saved' }) });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 1, file: file(9 * 1024 * 1024), type: 'pdf' }), /confirm.*chunk/i);
  assert.equal(client.requests.length, 1);
  assert.equal(client.completions.length, 0);
});

test('a successful chunked upload preserves its owner and reports completion after its resource is confirmed', async () => {
  const progress = [];
  const client = setup({ respond: (xhr) => xhr.finish(200, {
    stored: true, upload_id: xhr.body.get('upload_id'), chunk_index: Number(xhr.body.get('chunk_index')),
  }) });
  const result = await client.uploadTrainingResource({ moduleId: 7, sectionId: 8, file: file(9 * 1024 * 1024), type: 'pdf', onProgress: (value) => progress.push(value) });
  assert.equal(result.id, 91);
  assert.equal(client.requests.length, 2);
  assert.equal(client.completions.length, 1);
  assert.equal(client.completions[0].options.auth, 'upload-owner-token');
  assert.equal(client.completions[0].options.body.module_id, 7);
  assert.equal(client.completions[0].options.body.section_id, 8);
  assert.deepEqual(progress, [100]);
});

test('a missing resource in the final response is not presented as a completed upload', async () => {
  const progress = [];
  const client = setup({ respond: (xhr) => xhr.finish(201, { message: 'Created' }) });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 1, file: file(), type: 'pdf', onProgress: (value) => progress.push(value) }), /confirm.*uploaded file/i);
  assert.equal(progress.includes(100), false);
});


test('a successful direct upload includes the reading-time requirement and reference', async () => {
  const client = setup({ respond: (xhr) => xhr.finish(201, { resource: { id: 92, module_id: 7 }, upload_id: xhr.body.get('upload_id') }) });
  const saved = await client.uploadTrainingResource({ moduleId: 7, sectionId: 8, file: file(), type: 'pdf', requiredMinutes: 11 });
  assert.equal(saved.id, 92);
  assert.equal(client.requests[0].body.get('required_minutes'), '11');
  assert.equal(client.requests[0].body.get('section_id'), '8');
  assert.match(client.requests[0].body.get('upload_id'), /^[0-9a-f-]{36}$/);
});

test('a malformed final response is reconciled by an owner-scoped GET without resending bytes', async () => {
  let reference;
  const progress = [];
  const client = setup({
    respond: (xhr) => { reference = xhr.body.get('upload_id'); xhr.finish(200, '<html>Proxy response</html>'); },
    lookup: (path, options) => {
      assert.equal(path, 'admin/training-modules/7/uploads/' + reference);
      assert.equal(options.auth, 'upload-owner-token');
      return { upload_id: reference, resource: { id: 93, module_id: 7, title: 'Saved' } };
    },
  });
  const saved = await client.uploadTrainingResource({ moduleId: 7, file: file(), type: 'pdf', onProgress: (value) => progress.push(value) });
  assert.equal(saved.id, 93);
  assert.equal(client.requests.length, 1);
  assert.equal(client.completions.length, 1);
  assert.equal(progress.at(-1), 100);
});

test('an unresolved receipt preserves uncertainty and an opaque reference without a second upload', async () => {
  const client = setup({ respond: (xhr) => xhr.finish(200, '') });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: file(), type: 'pdf' }),
    (error) => error.uploadUncertain === true && error.httpStatus === 200 && /^[0-9a-f-]{36}$/.test(error.uploadId));
  assert.equal(client.requests.length, 1);
  assert.equal(client.completions.length, 1);
});

test('chunk completion timeout is recovered using a GET and preserves zero or positive required minutes', async () => {
  let reference;
  const client = setup({
    respond: (xhr) => { reference = xhr.body.get('upload_id'); xhr.finish(200, { stored: true, upload_id: reference, chunk_index: Number(xhr.body.get('chunk_index')) }); },
    complete: (_path, options) => { assert.equal(options.body.required_minutes, 0); throw Object.assign(new Error('Timed out'), { status: 0 }); },
    lookup: () => ({ upload_id: reference, resource: { id: 94, module_id: 7, required_minutes: 0 } }),
  });
  const saved = await client.uploadTrainingResource({ moduleId: 7, file: file(9 * 1024 * 1024), type: 'pdf', requiredMinutes: 0 });
  assert.equal(saved.id, 94);
  assert.equal(client.requests.length, 2);
  assert.equal(client.requests[0].body.get('module_id'), '7');
  assert.deepEqual(client.completions.map(({ options }) => options.method), ['POST', 'GET']);
});

test('a receipt for the wrong module or reference is never accepted as success', async () => {
  const client = setup({
    respond: (xhr) => xhr.finish(200, ''),
    lookup: () => ({ upload_id: '00000000-0000-4000-8000-000000000000', resource: { id: 95, module_id: 9 } }),
  });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: file(), type: 'pdf' }), (error) => error.uploadUncertain === true);
  assert.equal(client.requests.length, 1);
});

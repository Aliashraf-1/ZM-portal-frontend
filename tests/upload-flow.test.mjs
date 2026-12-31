import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { afterEach, test } from 'node:test';
import { transform } from 'esbuild';

const originalXHR = globalThis.XMLHttpRequest;
const source = await readFile(new URL('../src/lib/content.js', import.meta.url), 'utf8');
const { code } = await transform(source, { format: 'cjs', target: 'es2022', sourcefile: 'content-under-test.js' });
afterEach(() => { globalThis.XMLHttpRequest = originalXHR; });

function setup({ respond, complete, receipt, checkpoint } = {}) {
  let token = 'upload-owner-token';
  const requests = [];
  const completions = [];
  const receipts = [];
  const checkpoints = [];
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
      if (/\/uploads\/[0-9a-f-]{36}$/i.test(path)) {
        receipts.push({ path, options });
        if (receipt) return receipt(path, options);
        throw Object.assign(new Error('Receipt missing'), { status: 404 });
      }
      if (path.includes('/chunks/')) {
        checkpoints.push({ path, options });
        if (checkpoint) return checkpoint(path, options);
        throw Object.assign(new Error('Checkpoint unavailable'), { status: 404 });
      }
      completions.push({ path, options });
      return complete ? complete(path, options) : { resource: { id: 91, title: 'Uploaded document' } };
    },
  };
  const compiledModule = { exports: {} };
  new Function('require', 'module', 'exports', code + '\n//# sourceURL=content-under-test.js')(
    (name) => { assert.equal(name, '@/lib/api'); return api; }, compiledModule, compiledModule.exports,
  );
  return { ...compiledModule.exports, requests, completions, receipts, checkpoints, changeSession: () => { token = 'different-user-token'; } };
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
  assert.equal(client.completions.length, 0);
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

test('a lost successful response recovers the exact persisted resource without another POST', async () => {
  const progress = [];
  const client = setup({
    respond: (xhr) => xhr.finish(200, '<html>Proxy response</html>'),
    receipt: () => ({ resource: { id: 91, module_id: 7, title: 'Uploaded document' } }),
  });
  const result = await client.uploadTrainingResource({ moduleId: 7, file: file(), type: 'pdf', requiredMinutes: 9, onProgress: (value) => progress.push(value) });
  assert.equal(result.id, 91);
  assert.equal(client.requests.length, 1);
  assert.equal(client.receipts.length, 1);
  assert.equal(client.requests[0].body.get('required_minutes'), '9');
  const ref = client.requests[0].body.get('upload_id');
  assert.match(ref, /^[0-9a-f-]{36}$/i);
  assert.ok(client.receipts[0].path.endsWith('/' + ref));
  assert.equal(client.receipts[0].options.auth, 'upload-owner-token');
  assert.deepEqual(progress, [100]);
});

test('an unconfirmed receipt preserves its reference and explicit resume reuses it', async () => {
  const client = setup({ respond: (xhr, count) => count === 1 ? xhr.ontimeout() : xhr.finish(200, { resource: { id: 91, module_id: 1 } }) });
  let reference;
  await assert.rejects(client.uploadTrainingResource({ moduleId: 1, file: file(), type: 'pdf', onReference: (id) => { reference = id; } }),
    (error) => error.uploadOutcome === 'uncertain' && error.requestId === reference);
  assert.equal(client.requests.length, 1);
  assert.equal(client.receipts.length, 1);
  const result = await client.uploadTrainingResource({ moduleId: 1, file: file(), type: 'pdf', uploadId: reference });
  assert.equal(result.id, 91);
  assert.equal(client.requests[1].body.get('upload_id'), reference);
});

test('a timed-out chunk completion is reconciled without retransmitting chunks', async () => {
  const client = setup({
    respond: (xhr) => xhr.finish(200, { stored: true, upload_id: xhr.body.get('upload_id'), chunk_index: Number(xhr.body.get('chunk_index')) }),
    complete: () => { throw Object.assign(new Error('Final response lost'), { status: 0 }); },
    receipt: () => ({ resource: { id: 92, module_id: 7 } }),
  });
  const result = await client.uploadTrainingResource({ moduleId: 7, sectionId: 8, file: file(9 * 1024 * 1024), type: 'pdf', requiredMinutes: 0 });
  assert.equal(result.id, 92);
  assert.equal(client.requests.length, 2);
  assert.equal(client.completions.length, 1);
  assert.equal(client.receipts.length, 1);
  assert.equal(client.completions[0].options.body.required_minutes, 0);
});

function videoFile(size = 9 * 1024 * 1024) {
  return new File([new Uint8Array(size)], 'training-video.mp4', { type: 'video/mp4' });
}

test('all video sizes up to 1 GiB select one direct multipart request, with no chunk calls', async () => {
  // Size metadata fixture only: no 1 GiB allocation or live transfer in this unit test.
  for (const size of [5, 25, 100, 250, 500, 1024].map(n => n * 1024 * 1024)) {
    const client = setup({ respond: xhr => xhr.finish(201, { resource: { id: 91, module_id: 7 } }) });
    const input = videoFile(24);
    Object.defineProperty(input, 'size', { value: size });
    const result = await client.uploadTrainingResource({ moduleId: 7, sectionId: 8, file: input, type: 'video', durationMinutes: 2 });
    assert.equal(result.id, 91);
    assert.equal(client.requests.length, 1);
    assert.match(client.requests[0].url, /resources\/upload$/);
    assert.equal(client.requests[0].body.get('file_size'), String(size));
    assert.equal(client.requests[0].body.get('section_id'), '8');
    assert.equal(client.requests[0].body.get('chunk_index'), null);
    assert.equal(client.completions.length, 0);
    assert.equal(client.checkpoints.length, 0);
    assert.equal(client.requests[0].timeout, 0);
  }
});

test('production video requests go directly to the trusted Laravel origin', async () => {
  const originalLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { origin: 'https://zameendost.online' } });
  try {
    const client = setup({ respond: xhr => xhr.finish(201, { resource: { id: 91, module_id: 7 } }) });
    await client.uploadTrainingResource({ moduleId: 7, file: videoFile(24), type: 'video', durationMinutes: 1 });
    assert.equal(client.requests[0].url, 'https://api.zameendost.online/api/admin/training-modules/7/resources/upload');
    assert.equal(client.requests[0].headers.Authorization, 'Bearer upload-owner-token');
  } finally {
    if (originalLocation) Object.defineProperty(globalThis, 'location', originalLocation);
    else delete globalThis.location;
  }
});

test('a video retry checks the receipt before sending bytes', async () => {
  const client = setup({ respond: () => assert.fail('Completed video must not be uploaded again'), receipt: () => ({ resource: { id: 98, module_id: 7, type: 'video' } }) });
  const result = await client.uploadTrainingResource({ moduleId: 7, file: videoFile(), type: 'video', durationMinutes: 2, uploadId: '36a3b169-3953-443d-829f-9f42b389cf3c' });
  assert.equal(result.id, 98);
  assert.equal(client.requests.length, 0);
  assert.equal(client.receipts.length, 1);
});

test('an unfinished legacy video reference retransmits the whole original file without collecting chunks', async () => {
  const reference = '36a3b169-3953-443d-829f-9f42b389cf3c';
  const client = setup({ respond: xhr => xhr.finish(201, { resource: { id: 91, module_id: 7 } }) });
  const result = await client.uploadTrainingResource({ moduleId: 7, file: videoFile(), type: 'video', durationMinutes: 2, uploadId: reference });
  assert.equal(result.id, 91);
  assert.equal(client.receipts.length, 1);
  assert.equal(client.requests.length, 1);
  assert.equal(client.requests[0].body.get('upload_id'), reference);
  assert.equal(client.checkpoints.length, 0);
  assert.equal(client.completions.length, 0);
});

test('a direct size limit or authorization rejection never silently falls back to chunks', async () => {
  for (const status of [413, 403]) {
    const client = setup({ respond: xhr => xhr.finish(status, '<html>Host rejected request</html>') });
    await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: videoFile(), type: 'video', durationMinutes: 1 }), error => error.status === status);
    assert.equal(client.requests.length, 1);
    assert.equal(client.completions.length, 0);
  }
});

test('a lost video response checks the committed receipt without a duplicate upload', async () => {
  let reads = 0;
  const client = setup({ respond: xhr => xhr.finish(502, '<html>Lost response</html>'), receipt: () => {
    if (++reads === 1) throw Object.assign(new Error('Receipt not visible yet'), { status: 404 });
    return { resource: { id: 92, module_id: 7, type: 'video' } };
  } });
  const result = await client.uploadTrainingResource({ moduleId: 7, file: videoFile(), type: 'video', durationMinutes: 2 });
  assert.equal(result.id, 92);
  assert.equal(client.requests.length, 1);
  assert.equal(client.completions.length, 0);
  assert.equal(client.receipts.length, 2);
});

test('invalid video size, duration or extension is rejected before upload', async () => {
  const client = setup({ respond: () => assert.fail('Invalid video must not be sent') });
  const tooBig = videoFile(24);
  Object.defineProperty(tooBig, 'size', { value: 1073741825 });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: tooBig, type: 'video', durationMinutes: 1 }), /1 GiB/);
  await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: videoFile(200), type: 'video', durationMinutes: 0.5 }), /whole minutes/);
  await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: file(), type: 'video', durationMinutes: 2 }), /MP4/);
  assert.equal(client.requests.length, 0);
});

test('video progress cannot reach 100 before a saved response', async () => {
  const values = [], phases = [];
  const client = setup({ respond: xhr => {
    xhr.upload.onprogress({ lengthComputable: true, loaded: 50, total: 100 });
    xhr.upload.onprogress({ lengthComputable: true, loaded: 100, total: 100 });
    assert.equal(values.includes(100), false);
    xhr.finish(201, { resource: { id: 91, module_id: 7 } });
  } });
  await client.uploadTrainingResource({ moduleId: 7, file: videoFile(100), type: 'video', durationMinutes: 2, onProgress: value => values.push(value), onStatus: status => phases.push(status.phase) });
  assert.deepEqual(values, [50, 99, 100]);
  assert.ok(phases.includes('finalizing'));
});

test('cancelling a direct transfer preserves the reference and never starts a second write', async () => {
  const controller = new AbortController();
  const client = setup({ respond: xhr => { xhr.abort = () => xhr.onabort(); controller.abort(); } });
  let reference;
  await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: videoFile(), type: 'video', durationMinutes: 2,
    signal: controller.signal, onReference: id => { reference = id; } }), error => /cancelled/i.test(error.message) && error.requestId === reference);
  assert.equal(client.requests.length, 1);
  assert.equal(client.completions.length, 0);
});

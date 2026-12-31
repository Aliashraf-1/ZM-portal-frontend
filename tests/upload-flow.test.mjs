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

function acknowledge(xhr) {
  xhr.finish(200, { stored: true, upload_id: xhr.body.get('upload_id'), chunk_index: Number(xhr.body.get('chunk_index')) });
}

test('a large video retries only the interrupted chunk with the same reference and exact bytes', async () => {
  const phases = [];
  const progress = [];
  const client = setup({ respond: (xhr, count) => count === 1 ? xhr.finish(502, '<html>Transient proxy failure</html>') : acknowledge(xhr) });
  const result = await client.uploadTrainingResource({ moduleId: 7, file: videoFile(), type: 'video', durationMinutes: 2, onStatus: status => phases.push(status.phase), onProgress: value => progress.push(value) });
  assert.equal(result.id, 91);
  assert.equal(client.requests.length, 3);
  assert.deepEqual(client.requests.map(xhr => xhr.body.get('chunk_index')), ['0','0','1']);
  assert.equal(new Set(client.requests.map(xhr => xhr.body.get('upload_id'))).size, 1);
  assert.equal(client.requests[0].body, client.requests[1].body);
  assert.equal(client.requests[0].body.get('chunk_bytes'), String(5 * 1024 * 1024));
  assert.equal(client.completions.length, 1);
  assert.equal(client.completions[0].options.body.file_size, 9 * 1024 * 1024);
  assert.equal(client.completions[0].options.body.duration_minutes, 2);
  assert.ok(phases.includes('retrying') && phases.includes('finalizing'));
  assert.equal(progress.at(-1), 100);
  assert.ok(progress.includes(99));
});

test('a video resume checks the completed receipt before sending any bytes', async () => {
  const client = setup({ respond: () => assert.fail('Completed video must not be uploaded again'), receipt: () => ({ resource: { id: 98, module_id: 7, type: 'video' } }) });
  const result = await client.uploadTrainingResource({ moduleId: 7, file: videoFile(), type: 'video', durationMinutes: 2, uploadId: '36a3b169-3953-443d-829f-9f42b389cf3c' });
  assert.equal(result.id, 98);
  assert.equal(client.requests.length, 0);
  assert.equal(client.completions.length, 0);
  assert.equal(client.receipts.length, 1);
});

test('video resume skips only server-verified chunks and uploads missing bytes', async () => {
  const reference = '36a3b169-3953-443d-829f-9f42b389cf3c';
  const client = setup({ respond: acknowledge, checkpoint: (path, options) => {
    const url = new URL(path, 'https://local.test');
    const index = Number(url.pathname.split('/').pop());
    assert.match(url.searchParams.get('sha256'), /^[a-f0-9]{64}$/);
    assert.equal(options.auth, 'upload-owner-token');
    return { upload_id: reference, chunk_index: index, stored: index === 0 };
  } });
  const result = await client.uploadTrainingResource({ moduleId: 7, file: videoFile(), type: 'video', durationMinutes: 2, uploadId: reference });
  assert.equal(result.id, 91);
  assert.equal(client.checkpoints.length, 2);
  assert.equal(client.requests.length, 1);
  assert.equal(client.requests[0].body.get('chunk_index'), '1');
  assert.equal(client.completions.length, 1);
});

test('a mismatched resume chunk stops without overwriting it or finalizing the upload', async () => {
  const client = setup({ respond: () => assert.fail('Conflicting chunk must not be overwritten'), checkpoint: () => { throw Object.assign(new Error('Select the original file'), { status: 409 }); } });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: videoFile(), type: 'video', durationMinutes: 2, uploadId: '36a3b169-3953-443d-829f-9f42b389cf3c' }), error => error.status === 409);
  assert.equal(client.requests.length, 0);
  assert.equal(client.completions.length, 0);
});

test('a rejected video chunk is not retried for a size limit or authorization failure', async () => {
  for (const status of [413,403]) {
    const client = setup({ respond: xhr => xhr.finish(status, { message: 'Request rejected' }) });
    await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: videoFile(), type: 'video', durationMinutes: 1 }), error => error.status === status && error.uploadOutcome === 'incomplete');
    assert.equal(client.requests.length, 1);
    assert.equal(client.completions.length, 0);
  }
});

test('a lost video finalization response is reconciled without duplicate final writes', async () => {
  let reads = 0;
  const client = setup({ respond: acknowledge, complete: () => { throw Object.assign(new Error('Final response lost'), { status: 0 }); }, receipt: () => {
    if (++reads === 1) throw Object.assign(new Error('Receipt not visible yet'), { status: 404 });
    return { resource: { id: 92, module_id: 7, type: 'video' } };
  } });
  const result = await client.uploadTrainingResource({ moduleId: 7, file: videoFile(), type: 'video', durationMinutes: 2 });
  assert.equal(result.id, 92);
  assert.equal(client.requests.length, 2);
  assert.equal(client.completions.length, 1);
  assert.equal(client.receipts.length, 2);
});

test('an invalid video duration or file extension is rejected before upload', async () => {
  const client = setup({ respond: () => assert.fail('Invalid video must not be sent') });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: videoFile(200), type: 'video', durationMinutes: 0.5 }), /whole minutes/);
  await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: file(), type: 'video', durationMinutes: 2 }), /MP4/);
  assert.equal(client.requests.length, 0);
});

test('a fresh 6 MiB video goes directly to storage without chunk or completion requests', async () => {
  const client = setup({ respond: xhr => xhr.finish(201, { resource: { id: 91, module_id: 7 } }) });
  const result = await client.uploadTrainingResource({ moduleId: 7, file: videoFile(6 * 1024 * 1024), type: 'video', durationMinutes: 2 });
  assert.equal(result.id, 91);
  assert.equal(client.requests.length, 1);
  assert.match(client.requests[0].url, /resources\/upload$/);
  assert.equal(client.requests[0].body.get('file_size'), String(6 * 1024 * 1024));
  assert.equal(client.completions.length, 0);
});

test('a definite direct size rejection checks the receipt and falls back using the same reference', async () => {
  const client = setup({ respond: xhr => xhr.url.endsWith('/resources/upload') ? xhr.finish(413, '<html>Limit</html>') : acknowledge(xhr) });
  const result = await client.uploadTrainingResource({ moduleId: 7, file: videoFile(6 * 1024 * 1024), type: 'video', durationMinutes: 2 });
  assert.equal(result.id, 91);
  assert.equal(client.requests.length, 3);
  assert.equal(client.receipts.length, 1);
  assert.equal(new Set(client.requests.map(xhr => xhr.body.get('upload_id'))).size, 1);
  assert.equal(client.completions.length, 1);
});

test('a direct video with an ambiguous response never falls back to another write', async () => {
  const client = setup({ respond: xhr => xhr.finish(502, '<html>Unknown outcome</html>') });
  await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: videoFile(6 * 1024 * 1024), type: 'video', durationMinutes: 2 }), error => error.uploadOutcome === 'uncertain');
  assert.equal(client.requests.length, 1);
  assert.equal(client.completions.length, 0);
});

test('large new video transfers at most two chunks at once and finalizes only once after all are acknowledged', async () => {
  let active = 0;
  let peak = 0;
  let confirmed = 0;
  const progress = [];
  const transfer = [];
  const client = setup({ respond: xhr => {
    active += 1; peak = Math.max(peak, active);
    const index = Number(xhr.body.get('chunk_index'));
    setTimeout(() => { active -= 1; confirmed += 1; acknowledge(xhr); }, index % 2 ? 5 : 15);
  }, complete: () => {
    assert.equal(confirmed, 4);
    return { resource: { id: 91, module_id: 7 } };
  } });
  const result = await client.uploadTrainingResource({ moduleId: 7, file: videoFile(20 * 1024 * 1024), type: 'video', durationMinutes: 2,
    onProgress: value => progress.push(value), onTransfer: value => transfer.push(value) });
  assert.equal(result.id, 91);
  assert.equal(peak, 2);
  assert.equal(client.requests.length, 4);
  assert.equal(client.completions.length, 1);
  assert.equal(transfer.at(-1).loadedBytes, 20 * 1024 * 1024);
  assert.equal(progress.at(-1), 100);
  assert.equal(progress.filter(n => n === 100).length, 1);
});

test('cancelling a video transfer preserves its reference and does not finalize', async () => {
  const controller = new AbortController();
  const client = setup({ respond: xhr => { xhr.abort = () => xhr.onabort(); controller.abort(); } });
  let reference;
  await assert.rejects(client.uploadTrainingResource({ moduleId: 7, file: videoFile(), type: 'video', durationMinutes: 2,
    signal: controller.signal, onReference: id => { reference = id; } }), error => /cancelled/i.test(error.message) && error.requestId === reference);
  assert.equal(client.requests.length, 1);
  assert.equal(client.completions.length, 0);
});

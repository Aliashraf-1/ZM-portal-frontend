import { apiRequest, getApiToken } from "@/lib/api";

export async function getTrainingCourses() {
  const response = await apiRequest("training/courses", { moduleReadRecovery: true });
  if (!Array.isArray(response?.courses)) throw new Error("The service did not return a valid training list. Please retry.");
  return response.courses;
}

export async function getTrainingCourse(slug) {
  const response = await apiRequest(`training/courses/${encodeURIComponent(slug)}`, { moduleReadRecovery: true });
  return response.course;
}

export async function getTrainingTest(slug) {
  const response = await apiRequest(`training/courses/${encodeURIComponent(slug)}/test`);
  return response.test;
}

export async function getTrainingTestById(testId) {
  const response = await apiRequest(`training/tests/${encodeURIComponent(testId)}`);
  return response.test;
}

export async function submitTrainingTest(slug, answers, submissionId = null) {
  return apiRequest(`training/courses/${encodeURIComponent(slug)}/test/submit`, {
    method: "POST",
    body: { answers, ...(submissionId ? { submission_id: submissionId } : {}) },
  });
}

export async function submitTrainingTestById(testId, answers, submissionId = null) {
  return apiRequest(`training/tests/${encodeURIComponent(testId)}/submit`, {
    method: "POST",
    body: { answers, ...(submissionId ? { submission_id: submissionId } : {}) },
  });
}

export function createSubmissionReference() {
  return makeUploadId();
}

export async function getTrainingSubmission(testId, submissionId) {
  try {
    const response = await apiRequest('training/tests/' + encodeURIComponent(testId) + '/submissions/' + encodeURIComponent(submissionId), { timeoutMs: 15000 });
    return response?.result || null;
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}

/**
 * Fetch the learner's locked answers for a test (#5). When the test is
 * configured for one-time selection, any answer already submitted in a
 * previous attempt is frozen and cannot be changed. The backend enforces the
 * lock; this feeds the UI so locked answers render as permanently selected.
 */
export async function getLockedAnswers(testId) {
  const response = await apiRequest(`training/tests/${encodeURIComponent(testId)}/locked-answers`);
  return {
    locked: Boolean(response.locked),
    lockedAnswers: response.lockedAnswers || {},
  };
}

function normalizeLegacyCourse(course, quiz = null) {
  const sections = (course.subsections || []).map((section) => ({
    id: section.id,
    module_id: course.id,
    slug: section.slug,
    title: section.title,
    content: section.content,
    section_type: "paragraph",
    callout_tone: "blue",
    estimated_minutes: section.estimatedMinutes || 10,
    sort_order: section.sortOrder || 0,
    is_active: section.isActive !== false,
    resources: (section.resources || []).map((resource) => ({
      id: resource.id,
      module_id: course.id,
      section_id: section.id,
      type: resource.type,
      source: resource.source || (resource.file_path ? "upload" : "url"),
      title: resource.title,
      url: resource.url,
      file_path: resource.file_path || null,
      duration_minutes: resource.durationMinutes || null,
      sort_order: resource.sortOrder || 0,
    })),
  }));
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    icon: course.icon,
    short_description: course.shortDesc || "",
    hero_heading: course.heroHeading || "",
    hero_description: course.heroDescription || "",
    overview: course.overview || "",
    estimated_minutes: course.estimatedMinutes || 15,
    sort_order: course.sortOrder || 0,
    is_active: course.isActive !== false,
    sections,
    resources: (course.resources || []).map((resource) => ({
      id: resource.id,
      module_id: course.id,
      section_id: null,
      type: resource.type,
      source: resource.source || (resource.file_path ? "upload" : "url"),
      title: resource.title,
      url: resource.url,
      file_path: resource.file_path || null,
      duration_minutes: resource.durationMinutes || null,
      sort_order: resource.sortOrder || 0,
    })),
    // Applicant quizzes use a separate legacy schema; don't silently expose or modify one as a module test.
    test: null,
    legacyQuiz: quiz,
  };
}

export async function getAdminModules() {
  const response = await apiRequest("admin/training-modules", { moduleReadRecovery: true });
  if (!Array.isArray(response?.modules)) throw new Error("The service did not return a valid training module list. Retry loading; existing modules have not been changed.");
  return response.modules;
}

export async function getAdminModule(identifier) {
  if (/^\d+$/.test(String(identifier))) {
    const response = await apiRequest(`admin/training-modules/${identifier}`, { moduleReadRecovery: true });
    return response.module;
  }
  // Keep bookmarked /admin/trainings/{old-course-slug} links working while the route moves to [id].
  const response = await apiRequest(`admin/courses/${encodeURIComponent(identifier)}`, { moduleReadRecovery: true });
  return normalizeLegacyCourse(response.course);
}

export async function createTrainingModule(data) {
  const response = await apiRequest("admin/training-modules", { method: "POST", body: data });
  return response.module;
}

export async function updateTrainingModule(id, data) {
  const response = await apiRequest(`admin/training-modules/${id}`, { method: "PUT", body: data });
  return response.module;
}

export async function deleteTrainingModule(id) {
  return apiRequest(`admin/training-modules/${id}`, { method: "DELETE" });
}

export async function reorderTrainingModules(ids) {
  const response = await apiRequest("admin/training-modules/reorder", { method: "POST", body: { ids } });
  return response.modules || [];
}

export async function createTrainingSection(moduleId, data) {
  const response = await apiRequest(`admin/training-modules/${moduleId}/sections`, { method: "POST", body: data });
  return response.section;
}

export async function updateTrainingSection(id, data) {
  const response = await apiRequest(`admin/training-sections/${id}`, { method: "PUT", body: data });
  return response.section;
}

export async function deleteTrainingSection(id) {
  return apiRequest(`admin/training-sections/${id}`, { method: "DELETE" });
}

export async function reorderTrainingSections(moduleId, ids) {
  const response = await apiRequest(`admin/training-modules/${moduleId}/sections/reorder`, { method: "POST", body: { ids } });
  return response.sections || [];
}

export async function getTrainingResources(moduleId) {
  const response = await apiRequest(`admin/training-modules/${moduleId}/resources`, { moduleReadRecovery: true });
  return response.resources || [];
}

export async function createTrainingResource(moduleId, data) {
  const response = await apiRequest(`admin/training-modules/${moduleId}/resources`, { method: "POST", body: data });
  return response.resource;
}

function assertUploadSession(token) {
  if (!token || getApiToken() !== token) {
    const error = new Error("Your sign-in changed during the upload. Check your uploaded files before trying again.");
    error.status = 401;
    throw error;
  }
}

function uploadedResource(response) {
  const resource = response?.resource;
  if (!resource || typeof resource !== "object" || Array.isArray(resource) || resource.id == null) {
    const error = new Error("The server did not confirm the uploaded file. Check the module resources before trying again.");
    error.status = 502;
    error.uploadOutcome = "uncertain";
    throw error;
  }
  return resource;
}

// The existing proxy already uses an 8 MiB direct-file threshold for PDFs.
// Larger direct limits must be explicitly verified on the actual host first.
const VIDEO_CHUNK_SIZE = 5 * 1024 * 1024;
const configuredDirectMiB = Number(process.env.NEXT_PUBLIC_VIDEO_DIRECT_UPLOAD_MB || 8);
const VIDEO_DIRECT_LIMIT = (Number.isFinite(configuredDirectMiB)
  ? Math.max(5, Math.min(32, Math.floor(configuredDirectMiB))) : 8) * 1024 * 1024;

function assertTransferActive(signal) {
  if (signal?.aborted) {
    const error = new Error("The upload was cancelled. Resume the same reference to continue.");
    error.status = 0;
    error.uploadOutcome = "incomplete";
    throw error;
  }
}

function waitForChunkRetry(ms, signal) {
  assertTransferActive(signal);
  return new Promise((resolve, reject) => {
    const finish = () => { signal?.removeEventListener("abort", cancel); resolve(); };
    const timer = setTimeout(finish, ms);
    function cancel() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      try { assertTransferActive(signal); } catch (error) { reject(error); }
    }
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

// Count unique logical bytes for progress, never count a verified resumed
// chunk as new network throughput. Only actual XHR progress samples contribute
// to speed; server acknowledgement can advance confirmed byte progress.
function videoTransferMeter(size, onProgress, onTransfer) {
  const bytes = new Map();
  let loadedBytes = 0;
  let networkBytes = 0;
  let started = null;
  let lastPercent = -1;
  return {
    report(index, amount, network = false) {
      const previous = bytes.get(index) || 0;
      const now = Date.now();
      const delta = amount - previous;
      bytes.set(index, amount);
      loadedBytes += delta;
      if (network && delta > 0) {
        if (started === null) started = now;
        else networkBytes += delta;
      }
      const elapsed = started === null ? 0 : (now - started) / 1000;
      const rate = elapsed >= 0.25 && networkBytes > 0 ? networkBytes / elapsed : null;
      const percent = Math.min(99, Math.round(100 * loadedBytes / size));
      if (percent !== lastPercent) { lastPercent = percent; onProgress(percent); }
      onTransfer({ loadedBytes, totalBytes: size, bytesPerSecond: rate,
        remainingSeconds: rate ? Math.max(0, (size - loadedBytes) / rate) : null });
    },
    reset() {
      bytes.clear(); loadedBytes = 0; networkBytes = 0; started = null; lastPercent = 0;
      onProgress(0); onTransfer({ loadedBytes: 0, totalBytes: size, bytesPerSecond: null, remainingSeconds: null });
    },
  };
}

function xhrRequest(path, body, onProgress, token, requestId, { signal, timeoutMs = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    assertUploadSession(token);
    assertTransferActive(signal);
    const xhr = new XMLHttpRequest();
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", cancel);
      callback(value);
    };
    const fail = error => finish(reject, error);
    const succeed = value => finish(resolve, value);
    const cancel = () => {
      try { xhr.abort(); }
      finally { uncertain("The upload was cancelled. Check or resume the same upload reference."); }
    };
    xhr.open("POST", `/api/${String(path).replace(/^\/+/, "")}`);
    // Allow slower mobile uploads time to finish; users can cancel transfers.
    xhr.timeout = timeoutMs;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("X-Request-ID", requestId);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === "function") onProgress(event.loaded, event.total);
    };
    const uncertain = (message) => {
      const error = new Error(message);
      error.status = 0;
      error.uploadOutcome = "uncertain";
      error.requestId = requestId;
      fail(error);
    };
    xhr.onerror = () => uncertain("The upload connection was interrupted. Check the module resources before trying again.");
    xhr.ontimeout = () => uncertain("The upload took too long. Check your connection and the module resources before trying again.");
    xhr.onabort = () => uncertain("The upload was cancelled. Check the module resources before trying again.");
    xhr.onload = () => {
      try { assertUploadSession(token); } catch (error) { fail(error); return; }
      let payload = null;
      try { payload = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch { payload = null; }
      if (xhr.status < 200 || xhr.status >= 300) {
        const validation = payload?.errors && typeof payload.errors === "object"
          ? Object.values(payload.errors).flat().find((value) => typeof value === "string") : null;
        const message = typeof payload?.message === "string" ? payload.message : null;
        const fallback = xhr.status === 401 ? "Your session has expired. Please sign in again."
          : xhr.status === 413 ? "This file is larger than the server allows. Please use a smaller file."
            : xhr.status === 429 ? "The upload service is busy. Wait briefly before resuming the same upload."
            : xhr.status === 507 ? "The server has insufficient storage for this upload. Contact an administrator."
            : xhr.status >= 500 ? "The upload service is temporarily unavailable. Please try again shortly."
              : `Upload failed (${xhr.status}).`;
        const error = new Error(validation || message || fallback);
        error.status = xhr.status;
        error.payload = payload;
        const retryAfter = xhr.getResponseHeader?.("Retry-After");
        if (retryAfter) {
          const delay = /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now();
          if (Number.isFinite(delay)) error.retryAfterMs = Math.max(0, delay);
        }
        error.requestId = requestId;
        error.uploadOutcome = xhr.status >= 500 || xhr.status === 408 ? "uncertain" : "rejected";
        fail(error);
        return;
      }
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        const error = new Error("The service returned an unexpected upload response. Check the module resources before trying again.");
        error.status = 502;
        error.requestId = requestId;
        error.uploadOutcome = "uncertain";
        // Never expose raw HTML, response bodies, or URLs that might contain credentials.
        error.responseKind = !xhr.responseText ? "empty" : /^\s*</.test(xhr.responseText) ? "html" : "invalid-json";
        fail(error);
        return;
      }
      succeed(payload);
    };
    signal?.addEventListener("abort", cancel, { once: true });
    try { xhr.send(body); } catch (error) { fail(error); }
  });
}

// Chunks are the only write we may automatically retry: the server verifies the
// same owner's upload ID, index and SHA-256 before accepting an existing chunk.
// Never replay direct uploads or finalization automatically.
async function sendVideoChunk(form, progress, token, requestId, index, total, onStatus, signal) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    assertUploadSession(token);
    assertTransferActive(signal);
    try {
      const ack = await xhrRequest("admin/uploads/chunk", form, progress, token, requestId, { signal, timeoutMs: 300000 });
      if (ack.stored !== true || ack.upload_id !== requestId || ack.chunk_index !== index) {
        const error = new Error("The server did not confirm this video chunk.");
        error.status = 502;
        error.uploadOutcome = "incomplete";
        throw error;
      }
      return ack;
    } catch (error) {
      const retryable = [0, 408, 425, 429, 500, 502, 503, 504].includes(error.status)
        && !/cancelled/i.test(error.message || "");
      if (!retryable || attempt === 2 || (error.retryAfterMs ?? 0) > 30000) throw error;
      assertUploadSession(token);
      onStatus({ phase: "retrying", chunk: index + 1, total, attempt: attempt + 2 });
      progress(0, 1);
      await waitForChunkRetry(Math.max(750 * (attempt + 1), error.retryAfterMs ?? 0), signal);
      assertUploadSession(token);
      onStatus({ phase: "uploading", chunk: index + 1, total });
    }
  }
}

// Only skip a chunk if the authenticated server has verified the exact bytes.
async function checkVideoChunk(chunk, index, total, requestId, token) {
  if (!globalThis.crypto?.subtle || typeof chunk.arrayBuffer !== "function") return null;
  assertUploadSession(token);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", await chunk.arrayBuffer());
  const sha = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  assertUploadSession(token);
  try {
    const query = new URLSearchParams({ total_chunks: String(total), chunk_bytes: String(chunk.size), sha256: sha });
    const saved = await apiRequest(`admin/uploads/${encodeURIComponent(requestId)}/chunks/${index}?${query}`, { auth: token, timeoutMs: 15000 });
    assertUploadSession(token);
    if (saved?.upload_id !== requestId || saved?.chunk_index !== index || typeof saved?.stored !== "boolean") return null;
    return saved.stored;
  } catch (error) {
    assertUploadSession(token);
    if ([401, 403, 409].includes(error.status)) throw error;
    // Older API releases or a transient read failure can still accept the
    // exact same chunk through the existing hash-checked upload endpoint.
    return null;
  }
}

function makeUploadId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
    const random = Math.random() * 16 | 0;
    return (character === "x" ? random : (random & 0x3 | 0x8)).toString(16);
  });
}

export async function getUploadReceipt(moduleId, requestId, token = getApiToken()) {
  assertUploadSession(token);
  try {
    const response = await apiRequest(
      'admin/training-modules/' + encodeURIComponent(moduleId) + '/uploads/' + encodeURIComponent(requestId),
      { auth: token, timeoutMs: 15000 }
    );
    assertUploadSession(token);
    const resource = uploadedResource(response);
    if (Number(resource.module_id) !== Number(moduleId)) throw new Error("The upload receipt did not match this module.");
    return resource;
  } catch (error) {
    assertUploadSession(token);
    if (error.status === 404) return null;
    throw error;
  }
}

export async function uploadTrainingResource({ moduleId, file, type, title, sectionId = null, durationMinutes = null, requiredMinutes = null, uploadId = null, onReference = () => {}, onProgress = () => {}, onStatus = () => {}, onTransfer = () => {}, signal }) {
  assertTransferActive(signal);
  if (!file) throw new Error("Choose a file before uploading.");
  if (!Number.isFinite(file.size) || file.size < 1 || file.size > 2147483648) throw new Error("Choose a non-empty file no larger than 2048 MB.");
  const isVideo = type === "video";
  if (isVideo && (!Number.isInteger(Number(durationMinutes)) || Number(durationMinutes) < 1 || Number(durationMinutes) > 120)) {
    throw new Error("Enter the video duration in whole minutes (1–120; round up a shorter video).");
  }
  if (isVideo && !/\.(mp4|webm|ogg|ogv)$/i.test(file.name)) throw new Error("Choose an MP4, WebM, or Ogg video. MP4 with H.264/AAC is recommended for mobile playback.");
  const requestId = uploadId || makeUploadId();
  const token = getApiToken();
  assertUploadSession(token);
  const details = { type, title: title || file.name.replace(/\.[^.]+$/, ""), section_id: sectionId || "", duration_minutes: durationMinutes || "", required_minutes: requiredMinutes ?? "" };
  onReference(requestId);
  let finalRequestStarted = false;
  let videoChunkSession = false;
  const meter = isVideo ? videoTransferMeter(file.size, onProgress, onTransfer) : null;
  try {
    // A previous final response may have been lost after committing the video.
    // Read the existing receipt before resending any bytes on an explicit resume.
    if (isVideo && uploadId) {
      onStatus({ phase: "checking" });
      let recovered;
      try { recovered = await getUploadReceipt(moduleId, requestId, token); }
      catch (error) { error.uploadOutcome = "uncertain"; throw error; }
      if (recovered) {
        onProgress(100);
        onStatus({ phase: "complete" });
        return recovered;
      }
    }
    let response;
    // Preserve the original 5 MiB boundaries for every resumed reference.
    // This also handles sessions created before the new direct-upload policy.
    const directLimit = isVideo ? (uploadId ? VIDEO_CHUNK_SIZE : VIDEO_DIRECT_LIMIT) : 8 * 1024 * 1024;
    let needsChunks = file.size > directLimit;
    if (!needsChunks) {
      assertTransferActive(signal);
      onStatus({ phase: "uploading" });
      const form = new FormData();
      Object.entries(details).forEach(([key, value]) => { if (value !== "") form.append(key, String(value)); });
      form.append("upload_id", requestId);
      if (isVideo) form.append("file_size", String(file.size));
      form.append("file", file, file.name);
      finalRequestStarted = true;
      try {
        response = await xhrRequest('admin/training-modules/' + moduleId + '/resources/upload', form, (loaded, total) => {
          if (isVideo) {
            meter.report(0, Math.min(file.size, Math.floor(file.size * loaded / total)), true);
            if (loaded >= total) onStatus({ phase: "finalizing" });
          } else onProgress(Math.min(99, Math.round((loaded / total) * 100)));
        }, token, requestId, { signal, timeoutMs: isVideo ? Math.min(600000, Math.max(300000, Math.ceil(file.size / 65536 * 1000) + 60000)) : 120000 });
      } catch (error) {
        // Only a definite size rejection can switch transport automatically.
        // Check the same receipt first, and never replay a timeout or a 5xx.
        if (!isVideo || uploadId || file.size <= VIDEO_CHUNK_SIZE || error.status !== 413) throw error;
        onStatus({ phase: "checking" });
        let saved;
        try { saved = await getUploadReceipt(moduleId, requestId, token); }
        catch (receiptError) { receiptError.uploadOutcome = "uncertain"; throw receiptError; }
        if (saved) {
          onProgress(100); onStatus({ phase: "complete" }); return saved;
        }
        assertTransferActive(signal);
        finalRequestStarted = false;
        meter.reset();
        needsChunks = true;
      }
    }
    if (needsChunks) {
      const chunkSize = VIDEO_CHUNK_SIZE;
      const totalChunks = Math.ceil(file.size / chunkSize);
      videoChunkSession = isVideo;
      let checkExisting = isVideo && Boolean(uploadId);
      // Two in-flight requests overlap network latency for fresh large videos.
      // The server still serializes writes for a given upload ID. Keep resumed
      // uploads sequential so a conflicting checkpoint is detected immediately.
      const concurrency = isVideo && !uploadId && totalChunks >= 3 ? 2 : 1;
      const transferController = new AbortController();
      const cancelTransfer = () => transferController.abort();
      if (signal?.aborted) cancelTransfer();
      else signal?.addEventListener("abort", cancelTransfer, { once: true });
      let nextIndex = 0;
      let confirmed = 0;
      let firstFailure = null;
      async function uploadChunk(index) {
        assertUploadSession(token);
        assertTransferActive(transferController.signal);
        const start = index * chunkSize;
        const chunk = file.slice(start, Math.min(file.size, start + chunkSize), file.type || "application/octet-stream");
        if (checkExisting) {
          onStatus({ phase: "checkingChunk", chunk: index + 1, total: totalChunks });
          const checkpoint = await checkVideoChunk(chunk, index, totalChunks, requestId, token);
          assertTransferActive(transferController.signal);
          if (checkpoint === true) {
            confirmed += 1;
            meter.report(index, chunk.size);
            return;
          }
          if (checkpoint === null) checkExisting = false;
        }
        const form = new FormData();
        form.append("upload_id", requestId);
        form.append("chunk_index", String(index));
        form.append("total_chunks", String(totalChunks));
        form.append("file", chunk, 'upload.part');
        if (isVideo) form.append("chunk_bytes", String(chunk.size));
        onStatus({ phase: "uploading", chunk: index + 1, total: totalChunks, confirmed, concurrency });
        const reportChunk = (loaded, total) => {
          if (isVideo) meter.report(index, Math.min(chunk.size, total > 0 ? Math.floor(chunk.size * loaded / total) : loaded), true);
          else onProgress(Math.min(99, Math.round(((start + Math.min(chunk.size, loaded)) / file.size) * 100)));
        };
        const acknowledged = isVideo
          ? await sendVideoChunk(form, reportChunk, token, requestId, index, totalChunks, onStatus, transferController.signal)
          : await xhrRequest("admin/uploads/chunk", form, reportChunk, token, requestId, { signal: transferController.signal });
        if (acknowledged.stored !== true || acknowledged.upload_id !== requestId || acknowledged.chunk_index !== index) {
          const error = new Error("The server did not confirm an upload chunk. Check the upload reference before trying again.");
          error.uploadOutcome = "incomplete";
          throw error;
        }
        confirmed += 1;
        if (isVideo) meter.report(index, chunk.size);
        onStatus({ phase: "uploading", chunk: index + 1, total: totalChunks, confirmed, concurrency });
      }
      async function worker() {
        while (!firstFailure && nextIndex < totalChunks) {
          const index = nextIndex++;
          try { await uploadChunk(index); }
          catch (error) {
            if (!firstFailure) { firstFailure = error; transferController.abort(); }
          }
        }
      }
      try {
        await Promise.all(Array.from({ length: concurrency }, () => worker()));
      } finally {
        signal?.removeEventListener("abort", cancelTransfer);
      }
      if (firstFailure) throw firstFailure;
      assertUploadSession(token);
      assertTransferActive(signal);
      if (confirmed !== totalChunks) throw new Error("One or more chunks were not confirmed. Resume the same upload.");
      onStatus({ phase: "finalizing" });
      finalRequestStarted = true;
      // Once finalization starts it is not safe to cancel or replay the write.
      response = await apiRequest("admin/uploads/complete", {
        method: "POST", auth: token, timeoutMs: isVideo ? 300000 : 120000,
        headers: { "X-Request-ID": requestId },
        body: {
          upload_id: requestId, total_chunks: totalChunks, file_name: file.name,
          module_id: moduleId, type, title: details.title,
          ...(isVideo ? { file_size: file.size } : {}),
          ...(sectionId ? { section_id: sectionId } : {}),
          ...(durationMinutes ? { duration_minutes: durationMinutes } : {}),
          ...(requiredMinutes != null ? { required_minutes: requiredMinutes } : {}),
        },
      });
    }
    assertUploadSession(token);
    const resource = uploadedResource(response);
    // Older API responses are compatible, but any supplied module ID must match.
    if (resource.module_id != null && Number(resource.module_id) !== Number(moduleId)) {
      const error = new Error("The upload response belongs to a different module.");
      error.status = 502;
      throw error;
    }
    onProgress(100);
    onStatus({ phase: "complete" });
    return resource;
  } catch (error) {
    error.requestId = requestId;
    const sameSession = getApiToken() === token;
    const uncertain = error.uploadOutcome === "uncertain" && (finalRequestStarted || isVideo && Boolean(uploadId)) || finalRequestStarted && (!error.status || error.status >= 500 || [408, 401].includes(error.status));
    if (uncertain && sameSession) {
      // Read-only reconciliation: never automatically repeat the final mutation.
      onStatus({ phase: "checking" });
      for (let check = 0; check < (isVideo && finalRequestStarted ? 2 : 1); check += 1) {
        try {
          if (check) await new Promise(resolve => setTimeout(resolve, 1500));
          const recovered = await getUploadReceipt(moduleId, requestId, token);
          if (recovered) {
            onProgress(100);
            onStatus({ phase: "complete" });
            return recovered;
          }
        } catch (receiptError) {
          if ([401, 403, 409].includes(receiptError.status) || getApiToken() !== token) break;
        }
      }
    }
    if (uncertain || !sameSession) error.uploadOutcome = "uncertain";
    else if (!finalRequestStarted && (error.uploadOutcome !== "rejected" || error.status >= 500 || videoChunkSession || isVideo && Boolean(uploadId))) error.uploadOutcome = "incomplete";
    else if (error.status === 409) error.uploadOutcome = "uncertain";
    else error.uploadOutcome = "rejected";
    throw error;
  }
}

export async function updateTrainingResource(id, data) {
  const response = await apiRequest(`admin/training-resources/${id}`, { method: "PUT", body: data });
  return response.resource;
}

export async function deleteTrainingResource(id) {
  return apiRequest(`admin/training-resources/${id}`, { method: "DELETE" });
}

export async function reorderTrainingResources(moduleId, ids, sectionId = null) {
  const response = await apiRequest(`admin/training-modules/${moduleId}/resources/reorder`, {
    method: "POST",
    body: { ids, ...(sectionId ? { section_id: sectionId } : {}) },
  });
  return response.resources || [];
}

export async function getAdminTrainingTest(moduleId) {
  const response = await apiRequest(`admin/training-modules/${moduleId}/test`, { moduleReadRecovery: true });
  return { tests: response.tests || [], test: response.test || null };
}

export async function createAdminTrainingTest(moduleId, data) {
  const response = await apiRequest(`admin/training-modules/${moduleId}/test`, { method: "POST", body: data });
  return response.test;
}

export async function updateAdminTrainingTest(moduleId, data) {
  const response = await apiRequest(`admin/training-modules/${moduleId}/test`, { method: "PUT", body: data });
  return response.test;
}

export async function updateAdminTrainingTestById(testId, data) {
  const response = await apiRequest(`admin/training-tests/${encodeURIComponent(testId)}`, { method: "PUT", body: data });
  return response.test;
}

export async function deleteAdminTrainingTest(moduleId) {
  return apiRequest(`admin/training-modules/${moduleId}/test`, { method: "DELETE" });
}

export async function deleteAdminTrainingTestById(testId) {
  return apiRequest(`admin/training-tests/${encodeURIComponent(testId)}`, { method: "DELETE" });
}

export async function createTrainingQuestion(moduleId, data) {
  const response = await apiRequest(`admin/training-modules/${moduleId}/test/questions`, { method: "POST", body: data });
  return response.question;
}

export async function updateTrainingQuestion(id, data) {
  const response = await apiRequest(`admin/training-questions/${id}`, { method: "PUT", body: data });
  return response.question;
}

export async function deleteTrainingQuestion(id) {
  return apiRequest(`admin/training-questions/${id}`, { method: "DELETE" });
}

export async function reorderTrainingQuestions(testId, ids) {
  const response = await apiRequest(`admin/training-tests/${testId}/questions/reorder`, { method: "POST", body: { ids } });
  return response.test;
}

// Legacy course editor endpoints remain for bookmarks and installed clients.
export async function getAdminCourses() {
  const response = await apiRequest("admin/courses");
  return response.courses || [];
}

export async function getAdminCourse(slug) {
  const response = await apiRequest(`admin/courses/${encodeURIComponent(slug)}`);
  return response.course;
}

export async function updateCourse(slug, data) {
  return apiRequest(`admin/courses/${encodeURIComponent(slug)}`, { method: "PUT", body: data });
}

export async function uploadLegacyTrainingResource(slug, { type, title, url, file, subsectionSlug }) {
  const body = new FormData();
  body.append("type", type);
  body.append("title", title);
  if (url) body.append("url", url);
  if (file) body.append("file", file);
  if (subsectionSlug) body.append("subsection_slug", subsectionSlug);
  return apiRequest(`admin/courses/${encodeURIComponent(slug)}/resources`, { method: "POST", body });
}

export async function reorderLegacyTrainingResources(slug, ids, subsectionSlug = null) {
  return apiRequest(`admin/courses/${encodeURIComponent(slug)}/resources/order`, {
    method: "PUT",
    body: { ids, subsection_slug: subsectionSlug },
  });
}

export async function getAdminQuiz(slug) {
  const response = await apiRequest(`admin/courses/${encodeURIComponent(slug)}/quiz`);
  return response.quiz;
}

export async function generateAdminQuiz(slug) {
  const response = await apiRequest(`admin/courses/${encodeURIComponent(slug)}/quiz/generate`, { method: "POST", body: {} });
  return response.quiz;
}

export async function saveAdminQuiz(slug, quiz) {
  const response = await apiRequest(`admin/courses/${encodeURIComponent(slug)}/quiz`, { method: "PUT", body: quiz });
  return response.quiz;
}

// ---- Roles (#3/#4) ----

export async function getRoles() {
  const response = await apiRequest("admin/roles");
  return response.roles || [];
}

export async function createRole(data) {
  const response = await apiRequest("admin/roles", { method: "POST", body: data });
  return response.role;
}

export async function updateRole(id, data) {
  const response = await apiRequest(`admin/roles/${encodeURIComponent(id)}`, { method: "PUT", body: data });
  return response.role;
}

export async function deleteRole(id) {
  return apiRequest(`admin/roles/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function syncRoleSections(id, sectionIds) {
  const response = await apiRequest(`admin/roles/${encodeURIComponent(id)}/sections`, {
    method: "POST",
    body: { section_ids: sectionIds },
  });
  return response.role;
}

export async function syncUserRoles(userId, roleIds) {
  const response = await apiRequest(`admin/users/${encodeURIComponent(userId)}/roles`, {
    method: "POST",
    body: { role_ids: roleIds },
  });
  return response.user;
}

// ---- AI test generation (#2) ----

export async function importPdfQuestions(moduleId, file) {
  if (!file) throw new Error("Choose a PDF file to import.");
  const form = new FormData();
  form.append("file", file, file.name);
  const response = await apiRequest(`admin/training-modules/${moduleId}/test/import-pdf`, {
    method: "POST",
    body: form,
  });
  return response;
}

export async function generateAdminTrainingTest(moduleId, data) {
  const response = await apiRequest(`admin/training-modules/${moduleId}/test/generate`, { method: "POST", body: data, timeoutMs: 150000 });
  return response.test;
}

export async function startTrainingAttempt(testId) {
  const response = await apiRequest("training/tests/" + encodeURIComponent(testId) + "/start", { method: "POST" });
  return response?.test;
}

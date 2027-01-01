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

// Browser-to-Laravel transport avoids the Next.js proxy for large video bodies.
const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;
const DOCUMENT_CHUNK_BYTES = 5 * 1024 * 1024;

function videoApiOrigin() {
  // Fixed trusted first-party production origin; never send a bearer token to
  // a URL supplied by an uploaded file, user input, or a third-party service.
  return globalThis.location?.origin === "https://zameendost.online"
    ? "https://api.zameendost.online" : "";
}

function assertTransferActive(signal) {
  if (signal?.aborted) {
    const error = new Error("The upload was cancelled. Resume the same reference to continue.");
    error.status = 0;
    error.uploadOutcome = "incomplete";
    throw error;
  }
}

function videoTransferMeter(size, onProgress, onTransfer) {
  const started = Date.now();
  let loadedBytes = 0;
  let lastPercent = -1;
  return (loaded, total) => {
    if (!total || total < 1) return;
    loadedBytes = Math.max(loadedBytes, Math.min(size, Math.floor(size * loaded / total)));
    const elapsed = (Date.now() - started) / 1000;
    const rate = elapsed >= 0.25 && loadedBytes > 0 ? loadedBytes / elapsed : null;
    const percent = Math.min(99, Math.floor(100 * loadedBytes / size));
    if (percent !== lastPercent) { lastPercent = percent; onProgress(percent); }
    onTransfer({ loadedBytes, totalBytes: size, bytesPerSecond: rate,
      remainingSeconds: rate ? Math.max(0, (size - loadedBytes) / rate) : null });
  };
}

function xhrRequest(path, body, onProgress, token, requestId, { signal, timeoutMs = 120000, directVideo = false } = {}) {
  return new Promise((resolve, reject) => {
    assertUploadSession(token);
    assertTransferActive(signal);
    const xhr = new XMLHttpRequest();
    let settled = false;
    let idleTimer;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(idleTimer);
      signal?.removeEventListener("abort", cancel);
      callback(value);
    };
    const fail = error => finish(reject, error);
    const succeed = value => finish(resolve, value);
    const cancel = () => {
      try { xhr.abort(); }
      finally { uncertain("The upload was cancelled. Check or resume the same upload reference."); }
    };
    xhr.open("POST", `${directVideo ? videoApiOrigin() : ""}/api/${String(path).replace(/^\/+/, "")}`);
    // Allow slower mobile uploads time to finish; users can cancel transfers.
    xhr.timeout = directVideo ? 0 : timeoutMs;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("X-Request-ID", requestId);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    // A progressing 1 GiB upload may legitimately take much longer than ten
    // minutes. Bound inactivity, not total transfer time. Allow more time for
    // the server to validate and publish after the last byte is transmitted.
    const armIdle = (ms) => {
      if (!directVideo || settled) return;
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        uncertain("The direct upload stopped responding. Check the saved upload before retrying the original file.");
        try { xhr.abort(); } catch { /* The reference is retained. */ }
      }, ms);
    };
    xhr.upload.onprogress = (event) => {
      armIdle(event.lengthComputable && event.loaded >= event.total ? 300000 : 180000);
      if (event.lengthComputable && typeof onProgress === "function") onProgress(event.loaded, event.total);
    };
    xhr.upload.onload = () => armIdle(300000);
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
          : xhr.status === 413 ? (directVideo ? "The host rejected this direct video upload because of its request size limit. Contact an administrator to configure support for 1 GiB videos. No chunk fallback was attempted." : "This file is larger than the server allows. Please use a smaller file.")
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
    armIdle(180000);
    try { xhr.send(body); } catch (error) { fail(error); }
  });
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
  const isVideo = type === "video";
  const maxBytes = isVideo ? MAX_VIDEO_BYTES : 2147483648;
  if (!Number.isFinite(file.size) || file.size < 1 || file.size > maxBytes) {
    throw new Error(isVideo ? "Choose a non-empty video no larger than 1 GiB (1024 MiB)." : "Choose a non-empty file no larger than 2048 MB.");
  }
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
  try {
    // Explicit video retries always reconcile first and then retransmit the
    // original full file once. No new video uses the legacy chunk endpoints.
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
    if (isVideo || file.size <= 8 * 1024 * 1024) {
      assertTransferActive(signal);
      onStatus({ phase: "uploading" });
      const form = new FormData();
      Object.entries(details).forEach(([key, value]) => { if (value !== "") form.append(key, String(value)); });
      form.append("upload_id", requestId);
      if (isVideo) form.append("file_size", String(file.size));
      form.append("file", file, file.name);
      const meter = isVideo ? videoTransferMeter(file.size, onProgress, onTransfer) : null;
      if (isVideo) onTransfer({ loadedBytes: 0, totalBytes: file.size, bytesPerSecond: null, remainingSeconds: null });
      finalRequestStarted = true;
      response = await xhrRequest('admin/training-modules/' + moduleId + '/resources/upload', form, (loaded, total) => {
        if (isVideo) {
          meter(loaded, total);
          if (loaded >= total) onStatus({ phase: "finalizing" });
        } else if (total > 0) onProgress(Math.min(99, Math.round((loaded / total) * 100)));
      }, token, requestId, { signal, directVideo: isVideo });
    } else {
      // Keep the established PDF/image upload protocol unchanged.
      const totalChunks = Math.ceil(file.size / DOCUMENT_CHUNK_BYTES);
      for (let index = 0; index < totalChunks; index += 1) {
        assertUploadSession(token);
        assertTransferActive(signal);
        const start = index * DOCUMENT_CHUNK_BYTES;
        const chunk = file.slice(start, Math.min(file.size, start + DOCUMENT_CHUNK_BYTES), file.type || "application/octet-stream");
        const form = new FormData();
        form.append("upload_id", requestId);
        form.append("chunk_index", String(index));
        form.append("total_chunks", String(totalChunks));
        form.append("file", chunk, "upload.part");
        onStatus({ phase: "uploading", chunk: index + 1, total: totalChunks });
        const ack = await xhrRequest("admin/uploads/chunk", form, loaded => onProgress(Math.min(99, Math.round(((start + Math.min(chunk.size, loaded)) / file.size) * 100))), token, requestId, { signal });
        if (ack.stored !== true || ack.upload_id !== requestId || ack.chunk_index !== index) {
          const error = new Error("The server did not confirm an upload chunk. Check the upload reference before trying again.");
          error.uploadOutcome = "incomplete";
          throw error;
        }
      }
      assertUploadSession(token);
      assertTransferActive(signal);
      onStatus({ phase: "finalizing" });
      finalRequestStarted = true;
      response = await apiRequest("admin/uploads/complete", {
        method: "POST", auth: token, timeoutMs: 120000,
        headers: { "X-Request-ID": requestId },
        body: {
          upload_id: requestId, total_chunks: totalChunks, file_name: file.name,
          module_id: moduleId, type, title: details.title,
          ...(sectionId ? { section_id: sectionId } : {}),
          ...(durationMinutes ? { duration_minutes: durationMinutes } : {}),
          ...(requiredMinutes != null ? { required_minutes: requiredMinutes } : {}),
        },
      });
    }
    assertUploadSession(token);
    const resource = uploadedResource(response);
    if (resource.module_id != null && Number(resource.module_id) !== Number(moduleId)) {
      const error = new Error("The upload response belongs to a different module.");
      error.status = 502;
      throw error;
    }
    if (isVideo) onTransfer({ loadedBytes: file.size, totalBytes: file.size, bytesPerSecond: null, remainingSeconds: null });
    onProgress(100);
    onStatus({ phase: "complete" });
    return resource;
  } catch (error) {
    error.requestId = requestId;
    const sameSession = getApiToken() === token;
    const uncertain = error.uploadOutcome === "uncertain" && (finalRequestStarted || isVideo && Boolean(uploadId)) || finalRequestStarted && (!error.status || error.status >= 500 || [408, 401].includes(error.status));
    if (uncertain && sameSession) {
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
    else if (!finalRequestStarted && (error.uploadOutcome !== "rejected" || error.status >= 500 || isVideo && Boolean(uploadId))) error.uploadOutcome = "incomplete";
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

/**
 * Prepare actual video evidence before creating an assessment job. This is
 * deliberately separate from question generation and never fabricates a
 * transcript from a filename or URL. Already-saved evidence requires no new
 * media transfer. Each paid analysis step is explicitly authorized and saved.
 */
export async function prepareAssessmentVideoSources({
  resources, transcripts = {}, token = getApiToken(), active = () => true,
  onStatus = () => {}, confirm = message => window.confirm(message),
  wait = ms => new Promise(resolve => setTimeout(resolve, ms)),
}) {
  const videos = resources.filter(item => item.type === "video" && !String(transcripts[item.id] || "").trim());
  if (!videos.length) return;
  const ensureActive = () => {
    if (!active() || !token || getApiToken() !== token) {
      throw new Error("The assessment setup was interrupted. Saved video analysis is preserved. Reopen the assessment to continue.");
    }
  };
  const pending = [];
  const pathFor = resource => "admin/training-resources/" + encodeURIComponent(resource.id) + "/video-analysis";
  const isReady = data => data?.source_ready === true || (data?.source_ready === undefined && data?.job?.status === "complete");
  for (const resource of videos) {
    ensureActive();
    if (!resource.file_path && !resource.transcript_text) {
      throw new Error("Add the actual transcript or captions for “" + resource.title + "”. External video links are not automatically downloaded. Upload the original video to Resources to use automatic analysis.");
    }
    onStatus("Checking saved lesson content: " + resource.title);
    try {
      const response = await apiRequest(pathFor(resource), { auth: token });
      ensureActive();
      if (isReady(response)) continue;
      if (!resource.file_path) throw new Error("This video has no stored file or usable saved transcript.");
      if (response.job?.status === "complete") throw new Error("The completed analysis does not contain enough usable lesson evidence. Review its content or provide a verified transcript.");
      pending.push(resource);
    } catch (cause) {
      throw new Error(resource.title + ": " + (cause.message || "Could not check video-analysis readiness."));
    }
  }
  if (!pending.length) {
    onStatus("Saved video lesson content is ready.");
    return;
  }
  ensureActive();
  if (!confirm("Automatically analyze the following selected training videos before generating the assessment?\n\n" +
    pending.map(item => item.title).join("\n") +
    "\n\nThe complete video may be sent to Gemini for temporary processing, or media may be extracted for the configured alternative AI provider. Processing can incur API charges. The original LMS files will not be changed.")) {
    throw new Error("Video analysis was not authorized. No new video was sent and no assessment was created.");
  }
  for (const resource of pending) {
    const path = pathFor(resource);
    try {
      ensureActive();
      onStatus("Preparing video analysis: " + resource.title);
      let next = (await apiRequest(path, { method: "POST", auth: token, body: { consent: true, native_video_consent: true } }))?.job;
      ensureActive();
      for (let step = 0; next?.status !== "complete"; step++) {
        if (!next || step >= 240) throw new Error("Analysis is not complete. Reopen the saved video analysis and resume.");
        const stage = ({ gemini_upload: "Sending complete video to Gemini", gemini_wait: "Gemini is processing video", gemini_extract: "Analyzing speech and visual content", gemini_analyze: "Identifying training objectives", inspect: "Inspecting video", transcribe: "Transcribing video", analyze: "Analyzing lesson objectives" })[next.stage] || "Preparing lesson evidence";
        onStatus(resource.title + " — " + stage + (next.duration_seconds > 0 ? " (" + next.processed_seconds + "/" + next.duration_seconds + " seconds analyzed)" : ""));
        ensureActive();
        // No automatic replay of an ambiguous or failed provider request.
        next = (await apiRequest(path + "/step", { method: "POST", auth: token, timeoutMs: 210000 }))?.job;
        ensureActive();
        if (next?.status === "running") throw new Error("Another analysis step is still running. Check saved progress before retrying.");
        if (next?.status === "paused") throw new Error(next.message || "Video analysis paused. Resume the saved job before generating questions.");
        if (next?.status !== "complete") {
          await wait(Math.max(2200, Math.min(30000, Number(next?.retry_after_ms) || 2200)));
          ensureActive();
        }
      }
      const verified = await apiRequest(path, { auth: token });
      ensureActive();
      if (!isReady(verified)) throw new Error("Video processing finished but usable lesson evidence was not confirmed. No assessment was created.");
      onStatus("Lesson content saved: " + resource.title);
    } catch (cause) {
      throw new Error(resource.title + ": " + (cause.message || "Video analysis could not be completed.") + " Saved analysis remains available; retry to resume.");
    }
  }
}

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

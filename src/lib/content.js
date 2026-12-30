import { apiRequest, getApiToken, getStoredSession } from "@/lib/api";

export async function getTrainingCourses() {
  const response = await apiRequest("training/courses");
  return response.courses || [];
}

export async function getTrainingCourse(slug) {
  const response = await apiRequest(`training/courses/${encodeURIComponent(slug)}`);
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

export async function submitTrainingTest(slug, answers) {
  return apiRequest(`training/courses/${encodeURIComponent(slug)}/test/submit`, {
    method: "POST",
    body: { answers },
  });
}

export async function submitTrainingTestById(testId, answers) {
  return apiRequest(`training/tests/${encodeURIComponent(testId)}/submit`, {
    method: "POST",
    body: { answers },
  });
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
  const response = await apiRequest("admin/training-modules");
  return response.modules || [];
}

export async function getAdminModule(identifier) {
  if (/^\d+$/.test(String(identifier))) {
    const response = await apiRequest(`admin/training-modules/${identifier}`);
    return response.module;
  }
  // Keep bookmarked /admin/trainings/{old-course-slug} links working while the route moves to [id].
  const response = await apiRequest(`admin/courses/${encodeURIComponent(identifier)}`);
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
  const response = await apiRequest(`admin/training-modules/${moduleId}/resources`);
  if (!Array.isArray(response?.resources)) throw new Error("The resource list could not be verified. Previously displayed resources have been kept.");
  return response.resources;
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

function uploadedResource(response, moduleId, uploadId, requireReceipt = false) {
  const resource = response?.resource;
  if (!resource || typeof resource !== "object" || Array.isArray(resource)
      || !/^[1-9]\d*$/.test(String(resource.id ?? ""))
      || (resource.module_id != null && String(resource.module_id) !== String(moduleId))
      || (requireReceipt && response.upload_id !== uploadId)
      || (response.upload_id != null && response.upload_id !== uploadId)) {
    const error = new Error("The server did not confirm the uploaded file. Check the module resources before trying again.");
    error.status = 502;
    throw error;
  }
  return resource;
}

function uploadError(message, status = 0, httpStatus = null) {
  const error = new Error(message);
  error.status = status;
  error.httpStatus = httpStatus;
  return error;
}

function xhrRequest(path, body, onProgress, token) {
  return new Promise((resolve, reject) => {
    assertUploadSession(token);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/" + String(path).replace(/^\/+/, ""));
    xhr.timeout = 120000;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("Authorization", "Bearer " + token);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === "function") onProgress(event.loaded, event.total);
    };
    xhr.onerror = () => reject(uploadError("The upload connection was interrupted."));
    xhr.ontimeout = () => reject(uploadError("The upload took too long. Check your connection and the module resources before trying again."));
    xhr.onabort = () => reject(uploadError("The upload was cancelled. Check the module resources before trying again."));
    xhr.onload = () => {
      try { assertUploadSession(token); } catch (error) { reject(error); return; }
      let payload = null;
      try { payload = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch { /* Do not expose proxy HTML. */ }
      if (xhr.status < 200 || xhr.status >= 300) {
        const validation = payload?.errors && typeof payload.errors === "object"
          ? Object.values(payload.errors).flat().find((value) => typeof value === "string") : null;
        const message = typeof payload?.message === "string" ? payload.message : null;
        const fallback = xhr.status === 401 ? "Your session has expired. Please sign in again."
          : xhr.status === 413 ? "This file is larger than the server allows. Please use a smaller file."
            : xhr.status >= 500 ? "The upload service is temporarily unavailable."
              : "Upload failed (" + xhr.status + ").";
        const error = uploadError(validation || message || fallback, xhr.status, xhr.status);
        reject(error);
        return;
      }
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        reject(uploadError("The service returned an unexpected upload response. Check the module resources before trying again.", 502, xhr.status));
        return;
      }
      resolve(payload);
    };
    xhr.send(body);
  });
}

export function createUploadId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  // HTTPS production browsers expose crypto.randomUUID. The fallback is only
  // an opaque correlation reference, never an authentication credential.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
    const random = Math.random() * 16 | 0;
    return (character === "x" ? random : (random & 0x3 | 0x8)).toString(16);
  });
}

const isUploadId = (value) => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

function pendingUploadKey(moduleId) {
  const accountId = getStoredSession()?.user?.id;
  return accountId != null ? "zd_pending_upload:" + accountId + ":" + moduleId : null;
}
export function getPendingUploadReference(moduleId) {
  try {
    const key = pendingUploadKey(moduleId);
    const id = key && window.localStorage.getItem(key);
    return isUploadId(id) ? id : null;
  } catch { return null; }
}
export function rememberPendingUploadReference(moduleId, uploadId) {
  try {
    const key = pendingUploadKey(moduleId);
    if (key && isUploadId(uploadId)) window.localStorage.setItem(key, uploadId);
  } catch { /* The in-memory editor state still blocks blind retries. */ }
}
export function clearPendingUploadReference(moduleId, uploadId) {
  try {
    const key = pendingUploadKey(moduleId);
    if (key && window.localStorage.getItem(key) === uploadId) window.localStorage.removeItem(key);
  } catch { /* Storage may be disabled. */ }
}

export async function getUploadReceipt(moduleId, uploadId, token = getApiToken()) {
  assertUploadSession(token);
  if (!isUploadId(uploadId)) throw new Error("Invalid upload reference.");
  try {
    const response = await apiRequest("admin/training-modules/" + encodeURIComponent(moduleId) + "/uploads/" + encodeURIComponent(uploadId), {
      method: "GET", auth: token, timeoutMs: 12000,
    });
    assertUploadSession(token);
    return uploadedResource(response, moduleId, uploadId, true);
  } catch (error) {
    if (error.status === 404 && getApiToken() === token) return null;
    throw error;
  }
}

// Only the final resource-creating request is reconciled. Chunks do not create
// resource records. No ambiguous POST is automatically repeated.
async function confirmFinalUpload(operation, moduleId, uploadId, token) {
  assertUploadSession(token);
  try {
    const response = await operation();
    assertUploadSession(token);
    return uploadedResource(response, moduleId, uploadId);
  } catch (error) {
    const sessionChanged = getApiToken() !== token;
    const uncertain = sessionChanged || error.status == null || error.status === 0 || error.status === 408 || error.status >= 500;
    if (!uncertain) throw error;
    if (!sessionChanged) {
      try {
        const saved = await getUploadReceipt(moduleId, uploadId, token);
        if (saved) return saved;
      } catch { /* No receipt is not proof of failure, and never licenses a replay. */ }
    }
    error.uploadUncertain = true;
    error.uploadId = uploadId;
    throw error;
  }
}

export async function uploadTrainingResource({ moduleId, file, type, title, sectionId = null, durationMinutes = null, requiredMinutes = null, uploadId = createUploadId(), onProgress = () => {} }) {
  if (!file || !file.size) throw new Error("Choose a non-empty file before uploading.");
  if (file.size > 2147483648) throw new Error("The file exceeds the 2048 MB upload limit.");
  if (!isUploadId(uploadId)) throw new Error("Invalid upload reference.");
  const token = getApiToken();
  assertUploadSession(token);
  const details = {
    type, title: title || file.name.replace(/\.[^.]+$/, ""), section_id: sectionId ?? "",
    duration_minutes: durationMinutes ?? "", required_minutes: requiredMinutes ?? "",
  };
  if (Array.from(details.title).length > 255 || Array.from(file.name).length > 255) {
    throw new Error("Use a file name and display title of no more than 255 characters.");
  }

  if (file.size <= 8 * 1024 * 1024) {
    const form = new FormData();
    Object.entries(details).forEach(([key, value]) => { if (value !== "") form.append(key, String(value)); });
    form.append("upload_id", uploadId);
    form.append("file", file, file.name);
    const resource = await confirmFinalUpload(() => xhrRequest("admin/training-modules/" + moduleId + "/resources/upload", form,
      (loaded, total) => onProgress(Math.min(99, Math.round((loaded / total) * 100))), token), moduleId, uploadId, token);
    onProgress(100);
    return resource;
  }

  const chunkSize = 5 * 1024 * 1024;
  const totalChunks = Math.ceil(file.size / chunkSize);
  for (let index = 0; index < totalChunks; index += 1) {
    const start = index * chunkSize;
    const chunk = file.slice(start, Math.min(file.size, start + chunkSize), file.type || "application/octet-stream");
    const form = new FormData();
    form.append("upload_id", uploadId);
    form.append("module_id", String(moduleId));
    form.append("chunk_index", String(index));
    form.append("total_chunks", String(totalChunks));
    form.append("file", chunk, file.name + ".part");
    const response = await xhrRequest("admin/uploads/chunk", form, (loaded, total) =>
      onProgress(Math.min(99, Math.round(((start + chunk.size * Math.min(1, loaded / total)) / file.size) * 100))), token);
    if (response.stored !== true || response.upload_id !== uploadId || response.chunk_index !== index) {
      throw new Error("The server did not confirm an upload chunk. No resource finalization was requested.");
    }
  }

  const resource = await confirmFinalUpload(() => apiRequest("admin/uploads/complete", {
    method: "POST", auth: token, timeoutMs: 120000,
    body: {
      upload_id: uploadId, total_chunks: totalChunks, file_name: file.name, module_id: moduleId, type, title: details.title,
      ...(sectionId != null ? { section_id: sectionId } : {}),
      ...(durationMinutes != null ? { duration_minutes: durationMinutes } : {}),
      ...(requiredMinutes != null ? { required_minutes: requiredMinutes } : {}),
    },
  }), moduleId, uploadId, token);
  onProgress(100);
  return resource;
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
  const response = await apiRequest(`admin/training-modules/${moduleId}/test`);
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

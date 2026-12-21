import { apiRequest } from "@/lib/api";

export async function getTrainingCourses() {
  const response = await apiRequest("training/courses");
  return response.courses || [];
}

export async function getTrainingCourse(slug) {
  const response = await apiRequest(`training/courses/${encodeURIComponent(slug)}`);
  return response.course;
}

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

export async function uploadTrainingResource(slug, { type, title, url, file, subsectionSlug }) {
  const body = new FormData();
  body.append("type", type);
  body.append("title", title);
  if (url) body.append("url", url);
  if (file) body.append("file", file);
  if (subsectionSlug) body.append("subsection_slug", subsectionSlug);
  return apiRequest(`admin/courses/${encodeURIComponent(slug)}/resources`, { method: "POST", body });
}

export async function reorderTrainingResources(slug, ids, subsectionSlug = null) {
  return apiRequest(`admin/courses/${encodeURIComponent(slug)}/resources/order`, {
    method: "PUT",
    body: { ids, subsection_slug: subsectionSlug },
  });
}

export async function deleteTrainingResource(id) {
  return apiRequest(`admin/resources/${id}`, { method: "DELETE" });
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

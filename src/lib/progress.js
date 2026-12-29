import { apiRequest } from "@/lib/api";

export async function getProgress() {
  return apiRequest("training/progress");
}

export async function recordTime(courseSlug, seconds, subsectionSlug = null, resourceId = null, { keepalive = false, signal } = {}) {
  const body = {
    course_slug: courseSlug,
    seconds: Math.max(1, Math.min(120, Math.round(Number(seconds) || 1))),
  };
  if (subsectionSlug) body.subsection_slug = subsectionSlug;
  if (resourceId) body.resource_id = resourceId;
  const response = await apiRequest("training/progress/heartbeat", {
    method: "POST",
    body,
    keepalive,
    signal,
  });
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("zd:progress-change", { detail: response }));
  return response;
}

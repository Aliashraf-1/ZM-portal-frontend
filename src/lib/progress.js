import { apiRequest } from "@/lib/api";

export async function getProgress() {
  return apiRequest("training/progress");
}

export async function recordTime(courseSlug, seconds, subsectionSlug = null, resourceId = null) {
  const response = await apiRequest("training/progress/heartbeat", {
    method: "POST",
    body: {
      course_slug: courseSlug,
      subsection_slug: subsectionSlug,
      ...(resourceId ? { resource_id: Number(resourceId) } : {}),
      seconds: Math.max(1, Math.min(120, Math.round(Number(seconds) || 1))),
    },
  });
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("zd:progress-change", { detail: response }));
  return response;
}

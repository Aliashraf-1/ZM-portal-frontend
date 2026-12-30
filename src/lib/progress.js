import { apiRequest } from "@/lib/api";

export async function getProgress() {
  return apiRequest("training/progress");
}

export async function recordTime(courseSlug, seconds, subsectionSlug = null, resourceId = null, { keepalive = false, signal, videoIntervals, videoPositionMs } = {}) {
  const body = {
    course_slug: courseSlug,
    seconds: Math.max(1, Math.min(120, Math.round(Number(seconds) || 1))),
  };
  if (subsectionSlug) body.subsection_slug = subsectionSlug;
  if (resourceId) body.resource_id = resourceId;
  if (Array.isArray(videoIntervals)) { body.video_intervals = videoIntervals; body.video_position_ms = videoPositionMs; }
  const response = await apiRequest("training/progress/heartbeat", {
    method: "POST",
    body,
    keepalive,
    signal,
  });
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("zd:progress-change", { detail: response }));
  return response;
}

export async function getVideoPlayback(resourceId) {
  const response = await apiRequest('training/resources/' + encodeURIComponent(resourceId) + '/playback');
  if (typeof response?.url !== 'string' || !response.url.startsWith('/api/training/media/')) throw new Error('The server did not issue a valid playback ticket.');
  return response.url;
}

export async function saveVideoPosition(resourceId, positionMs) {
  return apiRequest('training/resources/' + encodeURIComponent(resourceId) + '/position', { method: 'POST', keepalive: true, body: { position_ms: Math.max(0, Math.min(7200000, Math.round(positionMs))) } });
}

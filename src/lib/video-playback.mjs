/**
 * Samples actual continuous media movement. A seek, pause, rate change,
 * buffering event, page suspension or hidden tab breaks the interval.
 * The backend independently bounds and deduplicates the submitted intervals.
 */
export function samplePlayback(previous, input) {
  const { key, now, currentTime, paused, seeking, ended, readyState, playbackRate, epoch } = input;
  if (paused || seeking || ended || readyState < 3 || playbackRate !== 1 ||
      !Number.isFinite(currentTime) || !Number.isFinite(now)) return { state: null, interval: null };
  const current = { key, epoch, now, position: Math.max(0, Math.round(currentTime * 1000)) };
  if (!previous || previous.key !== key || previous.epoch !== epoch) return { state: current, interval: null };
  const elapsed = now - previous.now;
  const media = current.position - previous.position;
  if (elapsed <= 0 || elapsed > 2200 || media <= 0 || media > elapsed + 250) return { state: current, interval: null };
  return { state: current, interval: { start: previous.position, end: current.position } };
}

export function mergePlaybackIntervals(intervals, next) {
  if (!next) return intervals;
  const last = intervals[intervals.length - 1];
  if (last && next.start <= last.end && next.start >= last.start && next.end >= last.end) return [...intervals.slice(0, -1), { start: last.start, end: next.end }];
  return [...intervals, next];
}

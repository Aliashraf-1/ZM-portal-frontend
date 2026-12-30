import assert from 'node:assert/strict';
import { test } from 'node:test';
import { samplePlayback, mergePlaybackIntervals } from '../src/lib/video-playback.mjs';

const state = (now, currentTime, extra = {}) => ({ key: 'resource:1', epoch: '0', now, currentTime, paused: false, seeking: false, ended: false, readyState: 4, playbackRate: 1, ...extra });
test('only continuous normal-speed video movement is eligible', () => {
  const start = samplePlayback(null, state(0, 2));
  assert.equal(start.interval, null);
  const playing = samplePlayback(start.state, state(1000, 3));
  assert.deepEqual(playing.interval, { start: 2000, end: 3000 });
  for (const input of [state(2000, 90), state(2000, 4, { seeking: true }), state(2000, 4, { paused: true }), state(2000, 4, { readyState: 2 }), state(2000, 5, { playbackRate: 2 }), state(9000, 4), state(2000, 4, { epoch: '1' }), state(2000, 4, { key: 'resource:2' })]) {
    assert.equal(samplePlayback(playing.state, input).interval, null);
  }
  assert.deepEqual(mergePlaybackIntervals([{ start: 2000, end: 3000 }], { start: 3000, end: 4000 }), [{ start: 2000, end: 4000 }]);
});

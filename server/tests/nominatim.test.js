// Control time and HTTP locally to check queue spacing and lookup deadlines.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createNominatim, createQueue } from '../src/services/nominatimService.js';
const env = {
  NOMINATIM_MIN_INTERVAL_MS: 1100,
  NOMINATIM_BASE_URL: 'https://example.invalid',
  NOMINATIM_USER_AGENT: 'Test',
  MAP_SIDE_KM: 2,
  GEO_CACHE_TTL_DAYS: 30,
};

// Isolate timer changes from other tests and prevent real network requests.
function setup() {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn());
}
// Restore native timing and HTTP after each check.
function cleanup() {
  vi.useRealTimers();
  vi.unstubAllGlobals();
}
beforeEach(setup);
afterEach(cleanup);

// Record each task start, including a failure in the middle of the queue.
async function spacing() {
  const starts = [];
  const enqueue = createQueue(1100);
  // Simulate one failed request and two successful ones.
  function task() {
    starts.push(Date.now());
    if (starts.length === 2) throw new Error('Offline');
  }
  const result = Promise.allSettled([enqueue(task), enqueue(task), enqueue(task)]);
  await vi.advanceTimersByTimeAsync(2199);
  expect(starts).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(1);
  await result;
  expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(1100);
  expect(starts[2] - starts[1]).toBeGreaterThanOrEqual(1100);
}
// Hold HTTP open until the service aborts it.
function stalled(url, { signal }) {
  // Reject the simulated network operation on cancellation.
  function wait(resolve, reject) {
    signal.addEventListener('abort', reject);
  }
  return new Promise(wait);
}
// Check the address deadline independently of the HTTP client's longer timeout.
async function deadline() {
  fetch.mockImplementation(stalled);
  const service = createNominatim(env, { findOne: vi.fn().mockResolvedValue(null) });
  const result = service.reverse(1, 2);
  await vi.advanceTimersByTimeAsync(3000);
  expect((await result) === 'Live location (1.00000, 2.00000)').toBe(true);
  const signal = fetch.mock.calls[0][1].signal;
  expect(signal.aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(5000);
  expect(signal.aborted).toBe(true);
}
test('spaces queued calls even after rejection', spacing);
test('address fallback at three seconds and HTTP abort at eight', deadline);

// Keep reverse lookup and search in the same queue, including overlapping cache misses.
async function sharedQueue() {
  const cache = {
    findOne: vi.fn().mockResolvedValue(null),
    updateOne: vi.fn().mockResolvedValue({}),
  };
  const service = createNominatim(env, cache);
  fetch
    .mockResolvedValueOnce(Response.json({ display_name: 'Test Street' }))
    .mockResolvedValueOnce(Response.json([]));
  const jobs = [service.reverse(1, 2), service.reverse(1, 2), service.search('Town')];
  await vi.advanceTimersByTimeAsync(1099);
  expect(fetch.mock.calls.length).toBe(1);
  await vi.advanceTimersByTimeAsync(1);
  const results = await Promise.all(jobs);
  expect(fetch.mock.calls.length).toBe(2);
  expect(results[0] === results[1] && results[0] === 'Test Street').toBe(true);
}
test('coalesces identical lookups and spaces reverse and search calls', sharedQueue);

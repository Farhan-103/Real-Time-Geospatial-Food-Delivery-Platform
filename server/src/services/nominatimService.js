// Share one queue and MongoDB cache across reverse lookups and explicit searches.

import { GeoCache } from '../models/GeoCache.js';
import { boxFromCenter } from '../utils/geo.js';
import { HttpError } from '../utils/httpError.js';

const dayMs = 86400000;
// Resolve after the requested delay, using the same clock as the queue.
function sleep(ms) {
  // Set one timer for the rest of the interval.
  function wait(resolve) {
    setTimeout(resolve, ms);
  }
  return new Promise(wait);
}
// Accept numeric JSON values and decimal strings from the place service.
function coordinate(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || !/^[-+]?\d+(\.\d+)?$/.test(value.trim())) return NaN;
  return Number(value);
}
// Serialize HTTP calls and keep a failed request from stopping the next one.
export function createQueue(interval) {
  let tail = Promise.resolve();
  let nextStart = 0;
  // Run a task only after the preceding request and the spacing interval.
  return function enqueue(task) {
    // Recheck the clock because a timer may wake up slightly early.
    async function run() {
      while (Date.now() < nextStart) await sleep(nextStart - Date.now());
      nextStart = Date.now() + interval;
      return task();
    }
    const result = tail.then(run);
    // Keep failures on the caller's promise and clear the queue for later work.
    tail = result.then(Boolean, Boolean);
    return result;
  };
}

// Require a nonempty display name before caching an address.
function addressText(data) {
  if (typeof data?.display_name !== 'string' || !data.display_name.trim())
    throw new Error('Missing place name');
  return data.display_name.trim();
}
// Convert Nominatim text coordinates into valid map centers for the client.
function places(rows, sideKm) {
  if (!Array.isArray(rows)) throw new Error('Invalid search response');
  const results = [];
  for (const row of rows) {
    try {
      const label = addressText(row);

      const lat = coordinate(row.lat),
        lng = coordinate(row.lon);
      boxFromCenter(lat, lng, sideKm);
      results.push({ label, lat, lng });
      if (results.length === 5) break;
    } catch {
      continue;
    }
  }
  return results;
}

// Create the lookup service once when the Express application starts.
export function createNominatim(env, cache = GeoCache) {
  const enqueue = createQueue(env.NOMINATIM_MIN_INTERVAL_MS);
  const pending = new Map();
  // Fetch one JSON response with the configured contact header and an eight-second limit.
  async function request(path, params) {
    const url = new URL(env.NOMINATIM_BASE_URL.replace(/\/$/, '') + '/' + path);
    url.search = new URLSearchParams({ format: 'jsonv2', ...params });
    const controller = new AbortController();
    const timer = setTimeout(controller.abort.bind(controller), 8000);
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': env.NOMINATIM_USER_AGENT },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Lookup failed');
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }
  // Ignore expired entries even before MongoDB's periodic TTL cleanup.
  async function lookup(key, path, params) {
    const hit = await cache.findOne({ key, expiresAt: { $gt: new Date() } });
    if (hit) return hit.value;
    const data = await enqueue(request.bind(null, path, params));
    const value = path === 'reverse' ? addressText(data) : places(data, env.MAP_SIDE_KM);
    const expiresAt = new Date(Date.now() + env.GEO_CACHE_TTL_DAYS * dayMs);
    await cache.updateOne({ key }, { $set: { value, expiresAt } }, { upsert: true });
    return value;
  }
  // Share one pending lookup between simultaneous requests for the same key.
  function cached(key, path, params) {
    if (!pending.has(key)) {
      const work = lookup(key, path, params).finally(pending.delete.bind(pending, key));
      pending.set(key, work);
    }
    return pending.get(key);
  }
  // Stop waiting after three seconds, including queue time. A late result can still fill the cache.
  async function reverse(lat, lng) {
    const fallback = 'Live location (' + lat.toFixed(5) + ', ' + lng.toFixed(5) + ')';
    const key = 'reverse:' + lat.toFixed(4) + ',' + lng.toFixed(4);
    let timer;
    // Return the fallback even if the request has not left the queue.
    function limit(resolve) {
      timer = setTimeout(resolve, 3000, fallback);
    }
    try {
      return await Promise.race([
        cached(key, 'reverse', { lat, lon: lng, zoom: 18 }),
        new Promise(limit),
      ]);
    } catch {
      return fallback;
    } finally {
      clearTimeout(timer);
    }
  }
  // Normalize equivalent place queries and translate failures into a public API error.
  async function search(query) {
    const q = query.trim().replace(/\s+/g, ' ').toLowerCase();
    try {
      return await cached('search:' + q, 'search', { q, limit: 5 });
    } catch {
      throw new HttpError(502, 'EXTERNAL_SERVICE_ERROR', 'Place search unavailable');
    }
  }
  return { reverse, search };
}

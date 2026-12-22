// Fetch OpenStreetMap restaurant data for customer discovery.
import { HttpError } from '../utils/httpError.js';

// Build the Overpass query in its required south, west, north, east order.
export function queryFor({ south, west, north, east }) {
  const bounds = [south, west, north, east].join(',');
  return `[out:json][timeout:25];
(
  node["amenity"~"restaurant|fast_food|cafe"](${bounds});
  way["amenity"~"restaurant|fast_food|cafe"](${bounds});
);
out center;`;
}

// Return complete elements or one safe error for network and upstream failures.
export async function fetchElements(box, env) {
  try {
    const response = await fetch(env.OVERPASS_URL, {
      method: 'POST',
      headers: {
        'User-Agent': env.NOMINATIM_USER_AGENT,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ data: queryFor(box) }),
      signal: AbortSignal.timeout(40000),
    });
    if (!response.ok) throw new Error('Import unavailable');
    const data = await response.json();
    // An Overpass timeout can return partial results with a remark and HTTP 200.
    if (data.remark || !Array.isArray(data.elements)) throw new Error('Incomplete import');
    return data.elements;
  } catch {
    throw new HttpError(502, 'EXTERNAL_SERVICE_ERROR', 'Restaurant import unavailable');
  }
}

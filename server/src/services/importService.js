// Discover claimable restaurants without storing customer locations in import history.
import { Restaurant } from '../models/index.js';
import { boxFromCenter, isPointInBox, toPoint } from '../utils/geo.js';
import { fetchElements } from './overpassClient.js';
import { HttpError } from '../utils/httpError.js';

// Keep the first valid instance of each OSM node or way inside the square.
export function cleanElements(elements, box) {
  const unique = new Map();
  for (const item of elements) {
    if (
      !['node', 'way'].includes(item?.type) ||
      !Number.isSafeInteger(item.id) ||
      item.id <= 0
    )
      continue;
    const tags = item.tags;
    if (typeof tags?.name !== 'string' || tags.name.trim().length < 2) continue;
    // Ways supply the center of their outline instead of a node position.
    const { lat, lon } = (item.type === 'way' ? item.center : item) ?? {};
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      Math.abs(lat) > 90 ||
      Math.abs(lon) > 180 ||
      !isPointInBox(lat, lon, box)
    )
      continue;
    const key = item.type + ':' + item.id;
    if (unique.has(key)) continue;
    const osmCuisine =
      typeof tags.cuisine === 'string' ? tags.cuisine.split(';')[0].trim().toLowerCase() : '';
    unique.set(key, {
      osmType: item.type,
      osmId: item.id,
      name: tags.name.trim(),
      location: toPoint(lat, lon),
      osmCuisine,
    });
  }
  return [...unique.values()];
}

// Insert new restaurants in one batch and leave existing timestamps and owner data intact.
async function insertNew(rows) {
  const operations = [];
  const now = new Date();
  for (const row of rows) {
    const { osmType, osmId } = row;
    // Disable automatic updatedAt on matches. Only newly inserted rows get timestamps.
    operations.push({
      updateOne: {
        filter: { osmType, osmId },
        upsert: true,
        timestamps: false,
        update: {
          $setOnInsert: {
            ...row,
            status: 'UNCLAIMED',
            owner: null,
            isOpen: false,
            rating: 0,
            ratingSum: 0,
            ratingCount: 0,
            createdAt: now,
            updatedAt: now,
          },
        },
      },
    });
  }
  if (!operations.length) return 0;
  const result = await Restaurant.bulkWrite(operations, { timestamps: false });
  return result.upsertedCount;
}

// Keep a bounded, temporary area cache for one server and share identical lookups.
export function createDiscovery(env) {
  const recent = new Map();
  const pending = new Map();
  const day = 24 * 60 * 60 * 1000;
  // Cache only complete responses, including valid empty areas. Failed requests can retry.
  async function load(key, box) {
    try {
      const rows = cleanElements(await fetchElements(box, env), box);
      await insertNew(rows);
      if (recent.size >= 500) recent.delete(recent.keys().next().value);
      recent.set(key, Date.now() + day);
    } finally {
      pending.delete(key);
    }
  }
  // Use the exact delivery square so a neighboring area never hides an uncovered edge.
  return function discover({ lat, lng }) {
    const box = boxFromCenter(lat, lng, env.MAP_SIDE_KM);
    const key = JSON.stringify(box);
    if (recent.get(key) > Date.now()) return;
    recent.delete(key);
    if (pending.has(key)) return pending.get(key);
    if (pending.size >= 2)
      throw new HttpError(503, 'DISCOVERY_BUSY', 'Restaurant discovery is busy');
    const work = load(key, box);
    pending.set(key, work);
    return work;
  };
}

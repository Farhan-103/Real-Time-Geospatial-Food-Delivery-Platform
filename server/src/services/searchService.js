// Build the customer search and the shared geographic stages for recommendations.
import { Restaurant } from '../models/Restaurant.js';
import { boxFromCenter, fromPoint, toPoint } from '../utils/geo.js';
import { HttpError } from '../utils/httpError.js';
import { detail } from './restaurantService.js';

// Use the saved delivery address only when neither coordinate was supplied.
export function resolveCenter({ lat, lng }, user) {
  if (lat === undefined && lng === undefined) {
    if (!user.deliveryAddress?.location)
      throw new HttpError(
        400,
        'LOCATION_REQUIRED',
        'Supply a location or save a delivery address',
      );
    return fromPoint(user.deliveryAddress.location);
  }
  if (lat === undefined || lng === undefined)
    throw new HttpError(400, 'VALIDATION_ERROR', 'Supply both coordinates', ['lat', 'lng']);
  return { lat, lng };
}

// Start with the geo index, then remove the parts of the circle outside the map square.
export function nearbyStages({ lat, lng }, env, filters = {}) {
  let box;
  try {
    box = boxFromCenter(lat, lng, env.MAP_SIDE_KM);
  } catch {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Unsupported map center', ['lat', 'lng']);
  }
  return [
    {
      $geoNear: {
        near: toPoint(lat, lng),
        key: 'location',
        distanceField: 'distanceMeters',
        maxDistance: env.SEARCH_MAX_DISTANCE_M,
        spherical: true,
        query: { ...filters, status: 'ACTIVE', isOpen: true },
      },
    },
    // MongoDB stores longitude first. Include points exactly on the square boundary.
    {
      $match: {
        'location.coordinates.0': { $gte: box.west, $lte: box.east },
        'location.coordinates.1': { $gte: box.south, $lte: box.north },
      },
    },
  ];
}

// Build only known Mongo filters, preserving zero price and time limits.
function filtersFor({ cuisine, minRating, maxPrice, maxTime }) {
  const filters = {};
  if (cuisine) {
    const choices = [];
    for (const part of cuisine.split(',')) choices.push(part.trim().toLowerCase());
    filters.cuisines = { $in: choices };
  }
  if (minRating !== undefined) filters.rating = { $gte: minRating };
  if (minRating > 0) filters.ratingCount = { $gt: 0 };
  if (maxPrice !== undefined) filters.priceForTwo = { $lte: maxPrice };
  if (maxTime !== undefined) filters.avgDeliveryTime = { $lte: maxTime };
  return filters;
}

const sorts = {
  distance: {},
  rating: { rating: -1 },
  time: { avgDeliveryTime: 1 },
  price: { priceForTwo: 1 },
};
// Build the pipeline used by both live search and the local explain report.
export function searchPipeline(center, options, env) {
  const { q, sort = 'distance', page = 1, limit = 10 } = options;
  const stages = nearbyStages(center, env, filtersFor(options));
  // Escape all special characters so names such as Cafe [1] match literally.
  if (q)
    stages.push({
      $match: { name: new RegExp(q.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&'), 'i') },
    });
  // Use id as the final tie breaker so equal distances never shuffle between pages.
  stages.push(
    { $sort: { ...sorts[sort], distanceMeters: 1, _id: 1 } },
    // Count the same filtered rows that feed the requested page.
    {
      $facet: {
        data: [{ $skip: (page - 1) * limit }, { $limit: limit }],
        total: [{ $count: 'count' }],
      },
    },
  );
  return stages;
}

// Aggregation rows lack Mongoose's id getter. Expose only the public restaurant fields.
export function summary(row) {
  return { ...detail({ ...row, id: String(row._id) }), distanceMeters: row.distanceMeters };
}

// Return one result page and the total count, including when the page is empty.
export async function search(center, options, env) {
  const [result] = await Restaurant.aggregate(searchPipeline(center, options, env));
  const { page = 1, limit = 10 } = options;
  return {
    data: result.data.map(summary),
    meta: { page, limit, total: result.total[0]?.count ?? 0 },
  };
}

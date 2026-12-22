// Verify search geometry, ranking and HTTP access with real MongoDB geo indexes.
import { beforeAll, afterAll, test, expect } from 'vitest';
import { ctx, setup, teardown, customer, expectStatus } from './setup.js';
import { restaurantRow } from './restaurantFactory.js';
import { Restaurant, User } from '../src/models/index.js';
import { boxFromCenter, toPoint } from '../src/utils/geo.js';
import { recommendationPipeline } from '../src/services/recommendationService.js';

const path = '/api/restaurants';
const recommended = path + '/recommended';
const center = { lat: 60, lng: 20 };
const names = ['Fresh', 'Cafe [A]', 'Kitchen', 'Corner'];
let buyer;
// Place four visible restaurants at increasing distances and add excluded examples.
async function start() {
  await setup();
  buyer = await customer('FoodSearch');
  const { north, east } = boxFromCenter(center.lat, center.lng, 2);
  const step = (north - center.lat) / 10;
  await Restaurant.insertMany([
    restaurantRow(1, center, {
      name: names[0],
      avgDeliveryTime: 25,
      priceForTwo: 300,
      cuisines: ['cafe'],
    }),
    restaurantRow(
      2,
      { ...center, lat: center.lat + step },
      {
        name: names[1],
        rating: 5,
        ratingCount: 1,
        priceForTwo: 400,
        avgDeliveryTime: 15,
        cuisines: ['cafe', 'pizza'],
      },
    ),
    restaurantRow(
      3,
      { ...center, lat: center.lat + step * 2 },
      { name: names[2], rating: 4.7, ratingCount: 500, priceForTwo: 200, avgDeliveryTime: 20 },
    ),
    restaurantRow(
      4,
      { lat: north, lng: east },
      { name: names[3], rating: 3, ratingCount: 50, priceForTwo: 200, avgDeliveryTime: 30 },
    ),
    // These points pass the circular distance test but cross one side of the map.
    restaurantRow(5, { lat: north + step, lng: center.lng }),
    restaurantRow(6, { lat: center.lat, lng: east + step }),
    restaurantRow(7, center, { isOpen: false }),
    restaurantRow(8, center, { status: 'SUSPENDED' }),
    restaurantRow(9, center, { status: 'APPROVED' }),
  ]);
}
beforeAll(start, 65000);
afterAll(teardown, 20000);

// Send one authenticated query and compare only the safe HTTP status on error.
async function get(query, url = path, status = 200, account = buyer) {
  const result = await ctx.api.get(url).auth(account.token, { type: 'bearer' }).query(query);
  expectStatus(result, status);
  return result.body;
}
// Extract the ordered names so tests never print the location payload.
function labels(body) {
  const result = [];
  for (const row of body.data) result.push(row.name);
  return result;
}
// Check exact boundaries, default distance order and public response shape.
async function bounds() {
  const result = await get(center);
  expect(labels(result)).toEqual(names);
  expect(result.meta).toEqual({ page: 1, limit: 10, total: 4 });
  expect(result.data[3].distanceMeters).toBeGreaterThan(1400);
  for (const row of result.data) {
    expect(Number.isFinite(row.distanceMeters)).toBe(true);
    expect(row.id).toMatch(/^[a-f0-9]{24}$/);
    expect(Object.keys(row.location).sort()).toEqual(['lat', 'lng']);
    expect('owner' in row || 'status' in row || 'osmId' in row).toBe(false);
  }
}
// Check individual filters, comma choices, escaped matching and a combined request.
async function filters() {
  const cases = [
    [{ cuisine: ' CAFE , Pizza ' }, [0, 1]],
    [{ cuisine: 'pizza,INDIAN' }, [1, 2, 3]],
    [{ minRating: 4.7 }, [1, 2]],
    [{ minRating: 0 }, [0, 1, 2, 3]],
    [{ minRating: 0.1 }, [1, 2, 3]],
    [{ maxPrice: 200 }, [2, 3]],
    [{ maxTime: 20 }, [1, 2]],
    [{ q: '[a]' }, [1]],
    [{ q: '.*' }, []],
    [{ maxPrice: 0 }, []],
    [{ maxTime: 0 }, []],
    [{ cuisine: 'cafe', minRating: 4, maxPrice: 400, maxTime: 15, q: 'CAFE' }, [1]],
  ];
  for (const [options, indices] of cases) {
    const expected = [];
    for (const i of indices) expected.push(names[i]);
    const body = await get({ ...center, ...options });
    expect(labels(body)).toEqual(expected);
    expect(body.meta.total).toBe(indices.length);
  }
}
// Check all sort keys and a tied price across two pages.
async function sorting() {
  for (const [sort, order] of Object.entries({
    distance: [0, 1, 2, 3],
    rating: [1, 2, 3, 0],
    price: [2, 3, 0, 1],
    time: [1, 2, 0, 3],
  })) {
    const expected = [];
    for (const i of order) expected.push(names[i]);
    expect(labels(await get({ ...center, sort }))).toEqual(expected);
  }
  const second = await get({ ...center, sort: 'price', limit: 1, page: 2 });
  expect(labels(second)).toEqual(['Corner']);
  expect(second.meta).toEqual({ page: 2, limit: 1, total: 4 });
  const empty = await get({ ...center, limit: 2, page: 3 });
  expect(empty.meta.total).toBe(4);
  expect(empty.data).toEqual([]);
}
// Compare the actual weighted scores with hand-calculated review examples.
async function ranking() {
  const result = await get(center, recommended);
  expect(labels(result)).toEqual(['Kitchen', 'Cafe [A]', 'Fresh', 'Corner']);
  expect('score' in result.data[0]).toBe(false);
  const rows = await Restaurant.aggregate(recommendationPipeline(center, ctx.env));
  expect(rows[0].score).toBeCloseTo((500 * 4.7 + 20 * 3.5) / 520);
  expect(rows[1].score).toBeCloseTo((5 + 20 * 3.5) / 21);
  expect(rows[2].score).toBe(ctx.env.RECO_GLOBAL_AVG);
}
// Reject invalid query values and prevent a missing coordinate from silently using saved data.
async function validation() {
  for (const url of [path, recommended]) {
    expect((await get({}, url, 400)).error.code).toBe('LOCATION_REQUIRED');
    expectStatus(await ctx.api.get(url), 401);
  }
  for (const query of [
    { lat: 0 },
    { lng: 0 },
    { lat: 86, lng: 0 },
    { lat: 0, lng: 180 },
    { ...center, limit: 51 },
    { ...center, page: 0 },
    { ...center, sort: 'unknown' },
    { ...center, minRating: 6 },
    { ...center, maxPrice: -1 },
    { ...center, maxTime: -1 },
    { ...center, cuisine: 'cafe,,pizza' },
  ]) {
    expect((await get(query, path, 400)).error.code).toBe('VALIDATION_ERROR');
  }
  const actor = await customer('SearchAdmin');
  await User.findByIdAndUpdate(actor.user.id, { role: 'admin' });
  for (const url of [path, recommended]) await get(center, url, 403, actor);
}
// Verify address fallback, explicit location priority and the ten-result limit in a separate area.
async function saved() {
  const actor = await customer('SavedSearch');
  await User.findByIdAndUpdate(actor.user.id, {
    deliveryAddress: { location: toPoint(center.lat, center.lng) },
  });
  expect(labels(await get({}, path, 200, actor))).toEqual(names);
  expect(labels(await get({}, recommended, 200, actor))).toHaveLength(4);
  await get({ lat: 0 }, path, 400, actor);
  const elsewhere = { lat: 0, lng: 0 };
  const rows = [];
  for (let i = 0; i < 12; i++) rows.push(restaurantRow(100 + i, { lat: 0, lng: i * 0.0001 }));
  await Restaurant.insertMany(rows);
  const result = await get(elsewhere, recommended, 200, actor);
  expect(result.data).toHaveLength(10);
  expect(result.data[0].name).toBe('Demo 100');
  expect(result.data[9].name).toBe('Demo 109');
  expect((await get(elsewhere, path, 200, actor)).meta.total).toBe(12);
}
test('square edges, corner, visibility and distances', bounds);
test('filters alone and combined', filters);
test('sort modes, ties and pagination totals', sorting);
test(
  'weighted scores favor established ratings and give new places the global average',
  ranking,
);
test('missing location, invalid queries and access control', validation);
test('saved location, explicit override and recommendation limit', saved);

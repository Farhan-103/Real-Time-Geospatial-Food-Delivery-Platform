// Check discovery using a private MongoDB and mocked Overpass responses.
import { afterAll, beforeAll, test, expect, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { ctx, customer, setup, teardown, expectStatus } from './setup.js';
import { actor } from './orderFixtures.js';
import { AreaImport, Restaurant, User } from '../src/models/index.js';
import { cleanElements, createDiscovery } from '../src/services/importService.js';
import { boxFromCenter, fromPoint, toPoint } from '../src/utils/geo.js';

const sample = new URL('./overpass-synthetic.json', import.meta.url);
const real = new URL('../../fixtures/overpass-sample.json', import.meta.url);
const http = vi.fn();
const point = { lat: 0, lng: 0 };
// Stub every external request before starting the application.
async function start() {
  vi.stubGlobal('fetch', http);
  await setup();
}
// Restore external request handling after the isolated database closes.
async function stop() {
  await teardown();
  vi.unstubAllGlobals();
}
beforeAll(start, 65000);
afterAll(stop, 20000);
// Send a customer discovery request with irrelevant values to check saved location precedence.
function post(account, path = '/api/map/discover') {
  return ctx.api.post(path).auth(account.token, { type: 'bearer' }).send({ lat: 10, lng: 10 });
}
// Return a fresh body for each mocked request.
function response(file = sample) {
  return Response.json(JSON.parse(readFileSync(file, 'utf8')));
}
// Verify permissions, failure recovery, deduplication and visibility of the new records.
async function discover() {
  const admin = await actor('Manager', 'admin');
  const buyer = await customer('NewBuyer');
  expectStatus(await post(admin, '/api/admin/areas/import'), 404);
  expectStatus(await post(admin), 403);
  expectStatus(await post(buyer), 400);
  expect(http).not.toHaveBeenCalled();
  await User.findByIdAndUpdate(buyer.user.id, {
    deliveryAddress: { location: toPoint(0, 0), text: 'Local' },
  });
  http.mockResolvedValueOnce(new Response(null, { status: 503 }));
  expectStatus(await post(buyer), 502);
  http.mockResolvedValueOnce(response());
  expectStatus(await post(buyer), 204);
  const [url, options] = http.mock.calls[0];
  expect(url === ctx.env.OVERPASS_URL).toBe(true);
  const box = boxFromCenter(0, 0, 2);
  expect(
    options.body.get('data').includes([box.south, box.west, box.north, box.east].join(',')),
  ).toBe(true);
  expect(await Restaurant.countDocuments({ status: 'UNCLAIMED', isOpen: false })).toBe(2);
  expect(await AreaImport.countDocuments()).toBe(0);
  const node = await Restaurant.findOne({ osmType: 'node' });
  expect(node.name).toBe('Demo [Cafe]');
  expect(node.osmCuisine).toBe('italian');
  node.name = 'Owner edit';
  node.status = 'ACTIVE';
  node.isOpen = true;
  await node.save();
  const before = await Restaurant.findById(node.id).lean();
  expectStatus(await post(await actor('SecondBuyer')), 204);
  expect(http).toHaveBeenCalledTimes(2);
  await User.findByIdAndUpdate(buyer.user.id, {
    'deliveryAddress.location': toPoint(0.001, 0),
  });
  http.mockResolvedValueOnce(response());
  expectStatus(await post(buyer), 204);
  expect(http).toHaveBeenCalledTimes(3);
  expect(await Restaurant.countDocuments()).toBe(2);
  expect(
    JSON.stringify(before) === JSON.stringify(await Restaurant.findById(node.id).lean()),
  ).toBe(true);
}
// Identical concurrent requests must share one lookup, including an empty result.
async function concurrent() {
  const lookup = createDiscovery(ctx.env);
  http.mockClear().mockResolvedValueOnce(Response.json({ elements: [] }));
  await Promise.all([lookup(point), lookup(point)]);
  await lookup(point);
  expect(http).toHaveBeenCalledTimes(1);
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 86400001);
  try {
    http.mockResolvedValueOnce(Response.json({ elements: [] }));
    await lookup(point);
    expect(http).toHaveBeenCalledTimes(2);
  } finally {
    clock.mockRestore();
  }
}
// Check the optional sample file locally without contacting Overpass.
async function realFixture() {
  const { elements } = await response(real).json();
  const rows = cleanElements(elements, { south: -90, west: -180, north: 90, east: 180 });
  expect(rows.length).toBeGreaterThan(0);
  http.mockResolvedValueOnce(response(real));
  await createDiscovery(ctx.env)(fromPoint(rows[0].location));
  expect(
    await Restaurant.exists({ osmType: rows[0].osmType, osmId: rows[0].osmId }),
  ).toBeTruthy();
}
test('only customers discover in their saved square and existing shops survive', discover);
test('concurrent discovery shares one lookup until coverage expires', concurrent);
test.skipIf(!existsSync(real))('discover from supplied Overpass sample', realFixture, 30000);

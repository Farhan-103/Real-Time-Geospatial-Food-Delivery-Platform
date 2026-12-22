// Exercise the user routes through Express and MongoDB with only fake upstream data.
import { beforeAll, afterAll, expect, test, vi } from 'vitest';
import { ctx, setup, teardown, customer, expectStatus } from './setup.js';
import { User, GeoCache } from '../src/models/index.js';

const me = '/api/me/address';
const search = '/api/geo/search';
const http = vi.fn();
// Install a local HTTP double before any application requests.
async function start() {
  vi.stubGlobal('fetch', http);
  await setup();
}
// Release temporary database resources and restore native fetch.
async function stop() {
  await teardown();
  vi.unstubAllGlobals();
}
beforeAll(start, 65000);
afterAll(stop, 20000);

// Send an authenticated request without printing its token or response.
function call(account, method, path, body) {
  return ctx.api[method](path).auth(account.token, { type: 'bearer' }).send(body);
}
// Test empty state, round-trip shape, cache rounding, expiry, fallback and deletion.
async function address() {
  const account = await customer('Address');
  const other = await customer('Neighbor');
  expect((await call(account, 'get', me)).body.data).toBeNull();
  http.mockResolvedValueOnce(Response.json({ display_name: 'Sample Street' }));
  const count = http.mock.calls.length;
  const result = await call(account, 'put', me, {
    lat: 5,
    lng: 10,
    note: ' Gate ',
    userId: other.user.id,
  });
  expectStatus(result, 200);
  const saved = result.body.data.address;
  expect(saved.text).toBe('Sample Street');
  expect(saved.note).toBe('Gate');
  expect(saved.location.lat === 5 && saved.location.lng === 10).toBe(true);
  expect(new Date(saved.updatedAt).toISOString()).toBe(saved.updatedAt);
  const [url, options] = http.mock.calls[count];
  expect(url.pathname).toBe('/reverse');
  expect(url.searchParams.get('zoom')).toBe('18');
  expect(options.headers['User-Agent'] === ctx.env.NOMINATIM_USER_AGENT).toBe(true);
  expect((await call(other, 'get', me)).body.data).toBeNull();
  expectStatus(await call(account, 'put', me, { lat: 5.00001, lng: 10 }), 200);
  expect(http.mock.calls.length - count).toBe(1);
  const latest = (await call(account, 'get', me)).body.data.address;
  expect(latest.note).toBe('');
  expect(latest.location.lat === 5.00001).toBe(true);
  await GeoCache.updateMany({ key: /^reverse:/ }, { $set: { expiresAt: new Date(0) } });
  http.mockRejectedValueOnce(new Error('offline'));
  const fallback = await call(account, 'put', me, { lat: 5, lng: 10 });
  expectStatus(fallback, 200);
  expect(fallback.body.data.address.text === 'Live location (5.00000, 10.00000)').toBe(true);
  expectStatus(await call(account, 'delete', me), 204);
  expect((await call(account, 'get', me)).body.data).toBeNull();
  expect((await User.findById(account.user.id)).deliveryAddress).toBeUndefined();
}
// Ensure bad locations and wrong roles never reach the external lookup.
async function guards() {
  const account = await customer('Guards');
  const count = http.mock.calls.length;
  expectStatus(await ctx.api.get(me), 401);
  for (const [lat, lng] of [
    [86, 0],
    [-86, 0],
    [0, 181],
    [0, -181],
    [0, 180],
    [null, 1],
    ['1', 1],
    [0, undefined],
  ]) {
    expectStatus(await call(account, 'put', me, { lat, lng }), 400);
  }
  expectStatus(await call(account, 'post', search, { q: '  ' }), 400);
  await User.findByIdAndUpdate(account.user.id, { role: 'admin' });
  expectStatus(await call(account, 'get', me), 403);
  expectStatus(await call(account, 'post', search, { q: 'test' }), 403);
  expect(http.mock.calls.length).toBe(count);
}
// Test normalized caching, per-account limits and a failed upstream response.
async function searches() {
  const account = await customer('Searcher');
  const other = await customer('Visitor');
  const count = http.mock.calls.length;
  const row = { display_name: 'City Hall', lat: '5', lon: '10' };
  http.mockResolvedValueOnce(Response.json([{ ...row, lat: '89' }, ...Array(7).fill(row)]));
  const result = await call(account, 'post', search, { q: ' City   Hall ' });
  expectStatus(result, 200);
  expect(result.body.data).toHaveLength(5);
  const item = result.body.data[0];
  expect(item.label === 'City Hall' && item.lat === 5 && item.lng === 10).toBe(true);
  const url = http.mock.calls[count][0];
  expect(url.pathname).toBe('/search');
  expect(url.searchParams.get('limit')).toBe('5');
  for (let i = 1; i < 10; i++)
    expectStatus(await call(account, 'post', search, { q: 'city hall' }), 200);
  expectStatus(await call(account, 'post', search, { q: 'city hall' }), 429);
  expectStatus(await call(other, 'post', search, { q: 'city hall' }), 200);
  expect(http.mock.calls.length - count).toBe(1);
  http.mockResolvedValueOnce(new Response(null, { status: 503 }));
  const failure = await call(other, 'post', search, { q: 'another place' });
  expectStatus(failure, 502);
  expect(failure.body.error.code).toBe('EXTERNAL_SERVICE_ERROR');
}
test('latest address, cache expiry, fallback and deletion', address, 12000);
test('invalid coordinates, input and roles', guards);
test(
  'search normalization, results, upstream error and user-specific limits',
  searches,
  12000,
);

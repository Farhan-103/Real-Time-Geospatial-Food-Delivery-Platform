// Test rating consistency under duplicate requests, failures and demo maintenance.
import { test, beforeAll, afterAll, expect, vi } from 'vitest';
import { teardown } from './setup.js';
import { fx, prepare, call, request, fixtureOrder } from './orderFixtures.js';
import { Order, Restaurant, Review } from '../src/models/index.js';
beforeAll(prepare, 65000);
afterAll(teardown);

// Return the customer review endpoint for one fixture order.
function url(order) {
  return '/api/orders/' + order.id + '/review';
}
// Block early ratings, other customers and values outside the review contract.
async function invalid() {
  const early = await fixtureOrder('READY');
  const delivered = await fixtureOrder('DELIVERED');
  expect((await call(fx.buyer, 'post', url(early), { rating: 5 }, 409)).error.code).toBe(
    'INVALID_TRANSITION',
  );
  await call(fx.other, 'post', url(delivered), { rating: 4 }, 403);
  for (const rating of [0, 6, 3.5, '4'])
    await call(fx.buyer, 'post', url(delivered), { rating }, 400);
  await call(fx.buyer, 'post', url(delivered), { rating: 3, comment: 'a'.repeat(501) }, 400);
}
// Verify a failed aggregate update leaves no review and permits a retry.
async function rollback() {
  const order = await fixtureOrder('DELIVERED');
  const update = vi
    .spyOn(Restaurant, 'findOneAndUpdate')
    .mockRejectedValueOnce(new Error('Simulated failure'));
  try {
    await call(fx.buyer, 'post', url(order), { rating: 4 }, 500);
  } finally {
    update.mockRestore();
  }
  expect(await Review.countDocuments({ order: order.id })).toBe(0);
  expect((await Order.findById(order.id)).reviewed).toBe(false);
}
// Submit two reviews for one order at once and verify the winner's public read views.
async function duplicate() {
  const order = await fixtureOrder('DELIVERED', { restaurant: fx.rival.shop.id });
  const body = { rating: 4, comment: 'Great food' };
  const pair = await Promise.all([
    request(fx.buyer, 'post', url(order), body),
    request(fx.buyer, 'post', url(order), body),
  ]);
  expect([pair[0].status, pair[1].status].sort()).toEqual([201, 409]);
  for (const result of pair) {
    if (result.status === 409) expect(result.body.error.code).toBe('ALREADY_REVIEWED');
    else expect(result.body.data.restaurant).toEqual({ rating: 4, ratingCount: 1 });
  }
  expect((await Order.findById(order.id)).reviewed).toBe(true);
  expect(await Review.countDocuments({ order: order.id })).toBe(1);
  const history = await call(fx.buyer, 'get', '/api/orders/my');
  expect(history.data[0].myRating).toBe(4);
  const owner = await call(fx.rival, 'get', '/api/owner/reviews');
  expect(owner.meta.total).toBe(1);
  expect(owner.data[0].authorName).toBe('Buyer');
  expect((await call(fx.owner, 'get', '/api/owner/reviews')).meta.total).toBe(0);
  const visible = await call(
    fx.other,
    'get',
    '/api/restaurants/' + fx.rival.shop.id + '/reviews',
  );
  expect(visible.data[0].comment).toBe('Great food');
}
// Concurrent real ratings must survive demo creation and cleanup with correct rounding.
async function totals() {
  const writes = [];
  for (const rating of [5, 4, 4]) {
    const order = await fixtureOrder('DELIVERED');
    writes.push(call(fx.buyer, 'post', url(order), { rating }, 201));
  }
  await Promise.all(writes);
  const shop = await Restaurant.findById(fx.shop.id);
  expect([shop.ratingSum, shop.ratingCount, shop.rating]).toEqual([13, 3, 4.33]);
  const seed = '/api/admin/demo/seed-reviews';
  const clear = '/api/admin/demo/reviews';
  await call(fx.owner, 'post', seed, {}, 403);
  const result = await call(fx.admin, 'post', seed, {});
  expect(result.data.created).toBeGreaterThanOrEqual(6);
  expect(result.data.created).toBeLessThanOrEqual(60);
  const guests = await Review.find({ restaurant: shop.id, isDemo: true });
  expect(guests.length).toBeGreaterThanOrEqual(3);
  let sum = 13;
  for (const row of guests) {
    expect(row.user).toBeNull();
    expect(row.order).toBeNull();
    sum += row.rating;
  }
  expect((await Restaurant.findById(shop.id)).ratingSum).toBe(sum);
  const last = await fixtureOrder('DELIVERED');
  const [removed] = await Promise.all([
    call(fx.admin, 'delete', clear),
    call(fx.buyer, 'post', url(last), { rating: 2 }, 201),
  ]);
  expect(removed.data.deleted).toBe(result.data.created);
  expect(await Review.countDocuments({ isDemo: true })).toBe(0);
  const saved = await Restaurant.findById(shop.id);
  expect([saved.ratingSum, saved.ratingCount, saved.rating]).toEqual([15, 4, 3.75]);
}
test('review eligibility and validation', invalid);
test('failed restaurant update removes inserted review', rollback);
test('parallel duplicate rating and role-specific read views', duplicate);
test('atomic averages and demo cleanup during a real submission', totals);

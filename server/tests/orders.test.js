// Check order placement, server totals, validation and private role views.
import { beforeAll, afterAll, test, expect } from 'vitest';
import { teardown } from './setup.js';
import { fx, prepare, call, actor, cart, fixtureOrder } from './orderFixtures.js';
import { User, MenuItem, Restaurant, DeliveryAgent } from '../src/models/index.js';
import { toPoint } from '../src/utils/geo.js';
beforeAll(prepare, 65000);
afterAll(teardown);
const path = '/api/orders';

// Invalid quantities, duplicate lines, foreign items and unavailable dishes cannot be ordered.
async function invalid() {
  const buyer = await actor('Validation');
  const unavailable = await MenuItem.create({
    restaurant: fx.shop.id,
    name: 'Unavailable',
    price: 1,
    isAvailable: false,
  });
  const extra = await MenuItem.create({ restaurant: fx.shop.id, name: 'Bread', price: 1 });
  const line = cart().items[0];
  for (const items of [
    [],
    [{ ...line, qty: 0 }],
    [{ ...line, qty: 21 }],
    [{ ...line, qty: 1.5 }],
    [line, line],
    [
      { ...line, qty: 20 },
      { menuItemId: extra.id, qty: 11 },
    ],
    [{ ...line, menuItemId: unavailable.id }],
    [{ ...line, menuItemId: fx.rival.item.id }],
    [{ ...line, menuItemId: 'bad' }],
    [{ ...line, qty: '2' }],
  ]) {
    const failure = await call(buyer, 'post', path, { ...cart(), items }, 400);
    expect(failure.error.code).toBe('VALIDATION_ERROR');
  }
  expect((await call(buyer, 'post', path, cart(), 429)).error.code).toBe('RATE_LIMITED');
}
// Placement uses the customer's saved square and verifies restaurant visibility.
async function availability() {
  const account = await actor('Address');
  await User.findByIdAndUpdate(account.user.id, { $unset: { deliveryAddress: 1 } });
  expect((await call(account, 'post', path, cart(), 400)).error.code).toBe('ADDRESS_REQUIRED');
  const far = await Restaurant.create({
    name: 'Far',
    osmType: 'node',
    osmId: 45,
    location: toPoint(0, 0.01),
    status: 'ACTIVE',
    isOpen: true,
  });
  expect(
    (await call(fx.buyer, 'post', path, { ...cart(), restaurantId: far.id }, 400)).error.code,
  ).toBe('RESTAURANT_OUT_OF_RANGE');
  for (const fields of [{ isOpen: false }, { isOpen: true, status: 'SUSPENDED' }]) {
    await Restaurant.findByIdAndUpdate(far.id, fields);
    expect(
      (await call(fx.buyer, 'post', path, { ...cart(), restaurantId: far.id }, 409)).error
        .code,
    ).toBe('RESTAURANT_NOT_AVAILABLE');
  }
  await call(fx.owner, 'post', path, cart(), 403);
}
// Confirm server-side arithmetic, immutable snapshots and per-account lists.
async function snapshots() {
  const account = await actor('Snapshot');
  const dish = await MenuItem.create({ restaurant: fx.shop.id, name: 'Soup', price: 0.1 });
  const body = cart();
  body.items = [
    { menuItemId: dish.id, qty: 10, price: 99, name: 'Changed' },
    { ...body.items[0], qty: 20, price: 0 },
  ];
  const { data } = await call(
    account,
    'post',
    path,
    { ...body, totalAmount: 0, addressNote: 'New note', customer: fx.other.user.id },
    201,
  );
  expect(data.totalAmount).toBe(204);
  expect(data.shortId).toBe(data.id.slice(-6).toUpperCase());
  expect(data.items[0]).toEqual({ menuItemId: dish.id, name: 'Soup', price: 0.1, qty: 10 });
  expect(data.assignment.state).toBe('IDLE');
  expect(data.statusHistory[0].by).toBe('user');
  await MenuItem.findByIdAndUpdate(dish.id, { price: 50, name: 'Different' });
  await User.findByIdAndUpdate(account.user.id, { $unset: { deliveryAddress: 1 } });
  const saved = (await call(account, 'get', path + '/' + data.id)).data;
  expect(saved.items[0].price).toBe(0.1);
  expect(saved.addressText).toBe('Test Street');
  expect(saved.addressNote).toBe('New note');
  expect((await call(account, 'get', path + '/my?limit=1')).meta.total).toBe(1);
  expect((await call(fx.other, 'get', path + '/my')).meta.total).toBe(0);
}
// Enforce customer, restaurant, admin and active delivery visibility.
async function privacy() {
  const order = await fixtureOrder();
  const url = path + '/' + order.id;
  for (const actor of [fx.other, fx.rival, fx.delivery])
    await call(actor, 'get', url, undefined, 403);
  const owner = (await call(fx.owner, 'get', url)).data;
  expect(owner.customerName).toBe('Buyer');
  expect(
    'deliveryLocation' in owner ||
      'location' in owner.restaurant ||
      'addressText' in owner ||
      'addressNote' in owner,
  ).toBe(false);
  const admin = (await call(fx.admin, 'get', url)).data;
  expect(Boolean(admin.deliveryLocation && admin.restaurant.location)).toBe(true);
  expect((await call(fx.rival, 'get', '/api/owner/orders')).meta.total).toBe(0);
  expect((await call(fx.admin, 'get', '/api/admin/orders?status=READY')).meta.total).toBe(0);
  const agent = await DeliveryAgent.create({
    code: 'D9999',
    location: toPoint(0, 0),
    status: 'BUSY',
    currentOrder: order.id,
  });
  order.status = 'ACCEPTED';
  order.assignment.state = 'ASSIGNED';
  order.assignment.assignedAgent = agent.id;
  await order.save();
  const task = (await call(fx.delivery, 'get', url)).data;
  expect(task.addressText).toBe('Test Street');
  expect('deliveryLocation' in task || 'location' in task.restaurant).toBe(false);
  expect(task.assignment.assignedAgent.code).toBe('D9999');
  order.addressText = 'Live location (0.00000, 0.00000)';
  await order.save();
  const masked = (await call(fx.delivery, 'get', url)).data;
  expect(masked.addressText === 'Live location').toBe(true);
  order.status = 'DELIVERED';
  await order.save();
  await call(fx.delivery, 'get', url, undefined, 403);
}
test('placement validation and per-user limit', invalid);
test('saved address, delivery range and availability', availability);
test('tampered prices, immutable snapshots and own pagination', snapshots);
test('order visibility for all four roles', privacy);

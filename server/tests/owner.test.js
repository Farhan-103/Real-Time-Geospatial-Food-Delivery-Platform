// Verify owner scoping, menu templates and restaurant visibility using the real local server.
import { beforeAll, afterAll, test, expect } from 'vitest';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { ctx, customer, setup, teardown, expectStatus } from './setup.js';
import { User, Restaurant, MenuItem } from '../src/models/index.js';
import { menuTemplates } from '../src/data/menuTemplates.js';
import { makePassword } from '../src/utils/passwords.js';
import { toPoint } from '../src/utils/geo.js';

const profile = '/api/owner/restaurant';
const menu = '/api/owner/menu';
const live = profile + '/go-live';
const open = profile + '/open';
const complete = { cuisines: [' Italian '], priceForTwo: 250.75, avgDeliveryTime: 25 };
let owner, other, user, admin;
// Prepare two separate owners, a customer and a reviewer.
async function start() {
  await setup();
  owner = await customer('OwnerA');
  other = await customer('OwnerB');
  user = await customer('Buyer');
  admin = await customer('Admin');
  await User.updateMany(
    { _id: { $in: [owner.user.id, other.user.id] } },
    { role: 'restaurant' },
  );
  await User.findByIdAndUpdate(admin.user.id, { role: 'admin' });
}
beforeAll(start, 65000);
afterAll(teardown, 20000);

// Create a separate restaurant for each scenario.
async function shop(id, fields = {}) {
  return Restaurant.create({
    name: 'Kitchen [' + id + ']',
    osmType: 'node',
    osmId: id,
    location: toPoint(0, 0),
    osmCuisine: 'pizza',
    ...fields,
  });
}
// Send an authenticated request and report only the status on failure.
async function call(account, method, path, body, status = 200) {
  const response = await ctx.api[method](path)
    .auth(account.token, { type: 'bearer' })
    .send(body);
  expectStatus(response, status);
  return response.body;
}
// Verify separate owners cannot edit one another's data or set private profile fields.
async function ownership() {
  const a = await shop(1, { owner: owner.user.id, status: 'APPROVED' });
  const b = await shop(2, { owner: other.user.id, status: 'APPROVED' });
  await call(user, 'get', profile, undefined, 403);
  await call(owner, 'get', '/api/admin/restaurants', undefined, 403);
  const result = await call(owner, 'patch', profile, {
    ...complete,
    owner: other.user.id,
    restaurantId: b.id,
    location: {},
    rating: 5,
    status: 'ACTIVE',
    name: 'Overwrite',
  });
  expect(result.data).toMatchObject({
    id: a.id,
    name: a.name,
    rating: 0,
    status: 'APPROVED',
    cuisines: ['italian'],
    osmCuisine: 'pizza',
  });
  expect((await call(other, 'get', profile)).data.cuisines).toEqual([]);
  await call(owner, 'patch', profile, { rating: 4 }, 400);
  const item = (
    await call(owner, 'post', menu, { name: 'Pasta', price: 140, restaurant: b.id }, 201)
  ).data;
  const path = menu + '/' + item.id;
  await call(other, 'patch', path, { price: 1 }, 403);
  await call(other, 'delete', path, undefined, 403);
  expect((await call(other, 'get', menu)).data).toHaveLength(0);
  expect(
    (await call(owner, 'patch', path, { price: 120, isAvailable: false })).data,
  ).toMatchObject({ price: 120, isAvailable: false });
  await call(owner, 'delete', path, undefined, 204);
  await call(owner, 'delete', path, undefined, 404);
}
// Check prices, availability, template mapping and all nine sample ranges.
async function templates() {
  const actor = await customer('SampleOwner');
  await User.findByIdAndUpdate(actor.user.id, { role: 'restaurant' });
  const record = await shop(3, {
    owner: actor.user.id,
    status: 'APPROVED',
    cuisines: ['south indian'],
  });
  for (const fields of [
    { price: -1 },
    { price: 2.345 },
    { price: '3' },
    { price: 5, isVeg: 'yes' },
    { price: 5, name: '  ' },
    {},
  ]) {
    await call(actor, 'post', menu, { name: 'Demo', ...fields }, 400);
  }
  await call(actor, 'post', menu + '/sample', { template: 'unknown' }, 400);
  expect(Object.keys(menuTemplates)).toHaveLength(9);
  for (const [name, rows] of Object.entries(menuTemplates)) {
    const input = name === 'south indian' ? {} : { template: name };
    const { data } = await call(actor, 'post', menu + '/sample', input);
    expect(data.length).toBeGreaterThanOrEqual(10);
    expect(data.length).toBeLessThanOrEqual(15);
    for (const [i, item] of data.entries()) {
      const [dish, min, max, isVeg] = rows[i];
      expect(item).toMatchObject({ name: dish, isVeg, isAvailable: true, category: name });
      expect(item.price).toBeGreaterThanOrEqual(min);
      expect(item.price).toBeLessThanOrEqual(max);
    }
  }
  expect(await MenuItem.countDocuments({ restaurant: record.id })).toBe(90);
}
// Test the checklist with no profile and then an unavailable menu item.
async function checklist() {
  const actor = await customer('Checklist');
  await User.findByIdAndUpdate(actor.user.id, { role: 'restaurant' });
  await shop(4, { owner: actor.user.id, status: 'APPROVED' });
  await call(actor, 'patch', open, { isOpen: true }, 409);
  const failure = await call(actor, 'post', live, {}, 400);
  expect(failure.error).toMatchObject({
    code: 'PROFILE_INCOMPLETE',
    details: ['cuisines', 'priceForTwo', 'avgDeliveryTime', 'availableMenuItem'],
  });
  await call(actor, 'patch', profile, complete);
  await call(actor, 'post', menu, { name: 'Unavailable', price: 12, isAvailable: false }, 201);
  expect((await call(actor, 'post', live, {}, 400)).error.details).toEqual([
    'availableMenuItem',
  ]);
}
// Capture both room deliveries before sending the corresponding HTTP action.
async function action(sockets, event, actor, method, path, body, id) {
  const pending = [];
  for (const socket of sockets)
    pending.push(once(socket, event, { signal: AbortSignal.timeout(3000) }));
  const result = await call(actor, method, path, body);
  for (const [message] of await Promise.all(pending)) {
    if (event === 'restaurant:hidden') expect(message).toEqual({ restaurantId: id });
    else {
      expect(message.restaurant.id).toBe(id);
      expect(Object.keys(message.restaurant).sort()).toEqual([
        'cuisines',
        'id',
        'location',
        'name',
        'rating',
        'status',
      ]);
    }
  }
  return result.data;
}
// Walk from a public claim to a live owner and verify customer access and both socket rooms.
async function onboarding() {
  const record = await shop(5);
  const form = {
    restaurantId: record.id,
    ownerName: 'Cafe Owner',
    ownerEmail: 'owner5@example.org',
    phone: '0000000000',
  };
  const { claimId } = (await call(user, 'post', '/api/claims', form, 201)).data;
  const credentials = (
    await call(admin, 'post', '/api/admin/claims/' + claimId + '/approve', {})
  ).data;
  const actor = (
    await call(user, 'post', '/api/auth/login', {
      email: form.ownerEmail,
      password: credentials.tempPassword,
    })
  ).data;
  await call(actor, 'get', profile, undefined, 403);
  await call(actor, 'post', '/api/auth/change-password', {
    currentPassword: credentials.tempPassword,
    newPassword: makePassword(),
  });
  await call(actor, 'patch', profile, complete);
  await call(actor, 'post', menu, { name: 'Soup', price: 50 }, 201);
  await call(actor, 'post', menu, { name: 'Hidden', price: 60, isAvailable: false }, 201);
  const path = '/api/restaurants/' + record.id;
  const manage = '/api/admin/restaurants/' + record.id;
  await call(user, 'get', path, undefined, 404);
  expectStatus(await ctx.api.get(path), 401);
  const sockets = [];
  try {
    for (const account of [user, admin]) {
      const socket = io(ctx.url, {
        auth: { token: account.token },
        transports: ['websocket'],
        reconnection: false,
      });
      sockets.push(socket);
      await once(socket, 'connect');
    }
    expect((await sockets[0].timeout(2000).emitWithAck('map:join', {})).ok).toBe(true);
    const publish = action.bind(null, sockets, 'restaurant:live');
    const hide = action.bind(null, sockets, 'restaurant:hidden');
    const active = await publish(actor, 'post', live, {}, record.id);
    expect(active).toMatchObject({ status: 'ACTIVE', isOpen: true });
    const view = (await call(user, 'get', path)).data;
    expect('status' in view || 'osmCuisine' in view || 'owner' in view).toBe(false);
    expect((await call(user, 'get', path + '/menu')).data).toHaveLength(1);
    expect((await call(actor, 'get', menu)).data).toHaveLength(2);
    await hide(actor, 'patch', open, { isOpen: false }, record.id);
    await call(user, 'get', path, undefined, 404);
    await publish(actor, 'patch', open, { isOpen: true }, record.id);
    await hide(admin, 'post', manage + '/suspend', {}, record.id);
    await call(user, 'get', path, undefined, 404);
    await call(user, 'get', path + '/menu', undefined, 404);
    await call(actor, 'patch', open, { isOpen: true }, 409);
    await call(actor, 'post', live, {}, 400);
    await call(admin, 'post', manage + '/suspend', {}, 409);
    const list = await call(
      admin,
      'get',
      '/api/admin/restaurants?status=SUSPENDED&q=%5B5%5D&limit=1',
    );
    expect(list.meta).toEqual({ page: 1, limit: 1, total: 1 });
    expect(list.data[0].id).toBe(record.id);
    const restored = await publish(admin, 'post', manage + '/unsuspend', {}, record.id);
    expect(restored).toMatchObject({ isOpen: true, status: 'ACTIVE' });
    await call(admin, 'post', manage + '/unsuspend', {}, 409);
    await call(actor, 'patch', open, { isOpen: false });
    await call(admin, 'post', manage + '/suspend', {});
    expect((await call(admin, 'post', manage + '/unsuspend', {})).data).toMatchObject({
      status: 'ACTIVE',
      isOpen: false,
    });
    await call(admin, 'post', manage + '/suspend', {});
    await call(actor, 'patch', profile, { cuisines: [] });
    expect((await call(admin, 'post', manage + '/unsuspend', {})).data).toMatchObject({
      status: 'APPROVED',
      isOpen: false,
    });
  } finally {
    for (const socket of sockets) socket.disconnect();
  }
}
test('ownership and protected fields', ownership);
test('menu validation and cuisine templates', templates);
test('Go Live checklist and availability', checklist);
test(
  'claim through Go Live, visibility events, suspension and restoration',
  onboarding,
  15000,
);

// The specified fallback status for an ownerless restaurant is APPROVED and closed.
async function ownerless() {
  const record = await shop(6);
  const path = '/api/admin/restaurants/' + record.id;
  await call(user, 'post', path + '/suspend', {}, 403);
  await call(admin, 'post', path + '/suspend', {});
  const result = await call(admin, 'post', path + '/unsuspend', {});
  expect(result.data).toMatchObject({ status: 'APPROVED', isOpen: false });
  await call(user, 'get', '/api/restaurants/' + record.id, undefined, 404);
}
test('only admins may suspend and ownerless restaurants stay hidden', ownerless);

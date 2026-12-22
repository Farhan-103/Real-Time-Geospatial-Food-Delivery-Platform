// Follow a real HTTP and Socket.io order from customer discovery to a customer rating.
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { io } from 'socket.io-client';
import { beforeAll, afterAll, test, expect, vi } from 'vitest';
import { ctx, setupWithDeadline, teardown, expectStatus, customer } from './setup.js';
import { call } from './orderFixtures.js';
import { seedAccounts } from '../src/services/seedService.js';
import { makePassword } from '../src/utils/passwords.js';
import { AssignmentEvent, DeliveryAgent } from '../src/models/index.js';
import { hasTimer } from '../src/jobs/timers.js';

const center = { lat: 0, lng: 0 };
// Answer both external services locally and reject any unexpected destination.
async function upstream(input) {
  const url = new URL(input);
  if (url.href === ctx.env.OVERPASS_URL)
    return Response.json({
      elements: [
        {
          type: 'node',
          id: 123,
          lat: 0,
          lon: 0,
          tags: { name: 'Lifecycle Cafe', cuisine: 'cafe' },
        },
      ],
    });
  if (url.pathname.endsWith('/reverse'))
    return Response.json({ display_name: 'Demo courtyard' });
  throw new Error('Unexpected external request');
}
// Shorten only the test deadline and generate the two real seed accounts.
async function start() {
  vi.stubGlobal('fetch', upstream);
  await setupWithDeadline(2);
  await seedAccounts(ctx.env, false, ctx.file);
}
// Clean up the real database and the local HTTP stub.
async function stop() {
  vi.unstubAllGlobals();
  await teardown();
}
beforeAll(start, 65000);
afterAll(stop, 20000);

// Open a session without including credentials in test diagnostics.
async function login(fields) {
  const res = await ctx.api.post('/api/auth/login').send(fields);
  expectStatus(res, 200);
  expect(res.headers['cache-control']).toBe('no-store');
  return res.body.data;
}
// Discover from the buyer's address, then claim and activate as separate roles.
async function publish(admin, buyer) {
  await call(buyer, 'post', '/api/map/discover', {}, 204);
  const matches = await ctx.api.get('/api/claims/restaurants').query({ q: 'Lifecycle' });
  const restaurantId = matches.body.data[0].id;
  const claim = await ctx.api.post('/api/claims').send({
    restaurantId,
    ownerName: 'Demo Owner',
    ownerEmail: 'owner@example.org',
    phone: '0000000000',
  });
  expectStatus(claim, 201);
  const approval = await call(
    admin,
    'post',
    '/api/admin/claims/' + claim.body.data.claimId + '/approve',
    {},
  );
  const { owner, tempPassword } = approval.data;
  const session = await login({ email: owner.email, password: tempPassword });
  expect(session.user.mustChangePassword).toBe(true);
  await call(session, 'post', '/api/auth/change-password', {
    currentPassword: tempPassword,
    newPassword: makePassword(),
  });
  await call(session, 'patch', '/api/owner/restaurant', {
    cuisines: ['cafe'],
    priceForTwo: 200,
    avgDeliveryTime: 15,
  });
  const item = await call(
    session,
    'post',
    '/api/owner/menu',
    { name: 'Demo lunch', price: 90.25 },
    201,
  );
  const live = await call(session, 'post', '/api/owner/restaurant/go-live', {});
  expect(live.data.status).toBe('ACTIVE');
  return { session, restaurantId, menuItemId: item.data.id };
}
// Wait for the actual room notification instead of polling a task endpoint.
async function nextOffer(socket) {
  const [{ offer }] = await once(socket, 'offer:new', { signal: AbortSignal.timeout(8000) });
  return offer;
}
// Decline twice, let the third timer fire naturally and take the fourth offer.
async function assign(delivery, owner, id) {
  const socket = io(ctx.url, {
    auth: { token: delivery.token },
    transports: ['websocket'],
    reconnection: false,
  });
  try {
    await once(socket, 'connect', { signal: AbortSignal.timeout(5000) });
    const path = '/api/delivery/offers/' + id + '/';
    const first = nextOffer(socket);
    await call(owner, 'post', '/api/owner/orders/' + id + '/accept', {});
    let card = await first;
    const agents = new Set();
    for (const action of ['decline', 'decline', 'timeout', 'accept']) {
      expect(card.orderId).toBe(id);
      agents.add(card.agentId);
      const next = action === 'accept' ? null : nextOffer(socket);
      if (action === 'timeout') {
        const [event] = await once(socket, 'offer:expired', {
          signal: AbortSignal.timeout(7000),
        });
        expect(event.agentId).toBe(card.agentId);
        expect(event.reason).toBe('TIMEOUT');
      } else {
        const response = await call(delivery, 'post', path + action, {
          agentId: card.agentId,
          expiresAt: card.expiresAt,
        });
        if (action === 'accept') expect(response.data.task.addressNote).toBe('Front desk');
      }
      if (next) card = await next;
    }
    expect(agents.size).toBe(4);
    expect(hasTimer(id)).toBe(false);
  } finally {
    socket.disconnect();
  }
}
// Complete the order, check the recorded event sequence and verify the customer review.
async function lifecycle() {
  const accounts = JSON.parse(readFileSync(ctx.file, 'utf8'));
  const admin = await login(accounts.admin);
  const delivery = await login(accounts.delivery);
  const buyer = await customer('Diner');
  await call(buyer, 'put', '/api/me/address', { ...center, note: 'Front desk' });
  const { session, restaurantId, menuItemId } = await publish(admin, buyer);
  const map = await call(buyer, 'get', '/api/map?lat=0&lng=0');
  expect(map.data.restaurants[0].id).toBe(restaurantId);
  const placed = await call(
    buyer,
    'post',
    '/api/orders',
    { restaurantId, items: [{ menuItemId, qty: 2 }] },
    201,
  );
  const { id, totalAmount } = placed.data;
  expect(totalAmount).toBe(180.5);
  await assign(delivery, session, id);
  for (const step of ['preparing', 'ready'])
    await call(session, 'post', '/api/owner/orders/' + id + '/' + step, {});
  for (const step of ['pickup', 'deliver'])
    await call(delivery, 'post', '/api/delivery/orders/' + id + '/' + step, {});
  const result = await call(buyer, 'get', '/api/orders/' + id);
  expect(result.data.status).toBe('DELIVERED');
  const history = await AssignmentEvent.find({ order: id }).sort({ _id: 1 }).select('type');
  const sequence = [];
  for (const row of history) sequence.push(row.type);
  expect(sequence).toEqual([
    'OFFERED',
    'DECLINED',
    'OFFERED',
    'DECLINED',
    'OFFERED',
    'TIMEOUT',
    'OFFERED',
    'ACCEPTED',
    'DELIVERED',
  ]);
  expect(await DeliveryAgent.countDocuments({ status: { $ne: 'FREE' } })).toBe(0);
  const rating = await call(
    buyer,
    'post',
    '/api/orders/' + id + '/review',
    { rating: 5 },
    201,
  );
  expect(rating.data.restaurant.rating).toBe(5);
  expect((await call(session, 'get', '/api/owner/reviews')).meta.total).toBe(1);
  await call(buyer, 'delete', '/api/me/address', undefined, 204);
  expect((await call(buyer, 'get', '/api/me/address')).data).toBeNull();
}
test(
  'full lifecycle with two declines, a real timeout and a fourth partner',
  lifecycle,
  30000,
);

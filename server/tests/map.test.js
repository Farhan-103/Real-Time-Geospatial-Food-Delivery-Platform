// Test authenticated map data, local history and notifications on the real HTTP server.
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { test, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { ctx, teardown, expectStatus } from './setup.js';
import { prepare, fx, call, cart, fixtureOrder } from './orderFixtures.js';
import { Restaurant, DeliveryAgent, AssignmentEvent } from '../src/models/index.js';
import { toPoint } from '../src/utils/geo.js';
import { logAssignment } from '../src/services/assignmentLog.js';
import { publishAgentStatus } from '../src/services/agentService.js';

const center = { lat: 0, lng: 0 };
const refresh = '/api/map/refresh-agents';
const spawn = '/api/admin/agents/spawn';
const clear = '/api/admin/agents';
const demo = '/api/map/demo-center';
beforeAll(prepare, 65000);
afterAll(teardown);
// Start each check with no agents and the two original restaurants active.
async function reset() {
  await DeliveryAgent.deleteMany({});
  await AssignmentEvent.deleteMany({});
  await Restaurant.updateMany({}, { $set: { status: 'ACTIVE', isOpen: true } });
}
beforeEach(reset);
// Request the local square without putting a raw query in test output.
async function snapshot(actor, query = center, status = 200) {
  const result = await ctx.api
    .get('/api/map')
    .query(query)
    .auth(actor.token, { type: 'bearer' });
  expectStatus(result, status);
  return result.body;
}
// Check authentication, role restrictions and rejected inputs before spawning.
async function guards() {
  expectStatus(await ctx.api.get('/api/map'), 401);
  for (const actor of [fx.owner, fx.delivery]) {
    await snapshot(actor, center, 403);
    await call(actor, 'post', refresh, center, 403);
    await call(actor, 'get', demo, undefined, 403);
  }
  await call(fx.buyer, 'post', spawn, center, 403);
  await call(fx.buyer, 'delete', clear, undefined, 403);
  await call(fx.buyer, 'get', '/api/admin/map', undefined, 403);
  expect((await snapshot(fx.buyer, {}, 400)).error.code).toBe('LOCATION_REQUIRED');
  for (const input of [{ lat: 0 }, { lat: 86, lng: 0 }, { lat: 0, lng: 180 }])
    await snapshot(fx.buyer, input, 400);
  for (const count of [-1, 0, 1.5, '2'])
    await call(fx.admin, 'post', spawn, { ...center, count }, 400);
  expect(await DeliveryAgent.countDocuments()).toBe(0);
}
// Order placement and later map loads must share one agent population.
async function ordering() {
  await call(fx.buyer, 'post', '/api/orders', cart(), 201);
  expect(await DeliveryAgent.countDocuments()).toBe(ctx.env.AGENTS_PER_AREA);
  const map = (await snapshot(fx.buyer)).data;
  expect(map.agents).toHaveLength(ctx.env.AGENTS_PER_AREA);
  expect(map.sideKm).toBe(2);
  expect(map.restaurants).toHaveLength(2);
  expect(Object.keys(map.agents[0]).sort()).toEqual([
    'code',
    'id',
    'location',
    'orderId',
    'status',
  ]);
  expect(Object.keys(map.restaurants[0]).sort()).toEqual([
    'cuisines',
    'id',
    'location',
    'name',
    'rating',
  ]);
}
// Check newest-first ordering, local filtering, and an unrestricted administrator snapshot.
async function history() {
  const order = await fixtureOrder();
  const rows = [];
  for (let i = 0; i < 23; i++) {
    rows.push({
      type: 'OFFERED',
      order: order.id,
      orderShortId: order.id.slice(-6).toUpperCase(),
      restaurantName: 'Local',
      restaurantLocation: fx.shop.location,
      agentCode: 'D' + (i + 1),
      at: new Date(1000 + i),
    });
  }
  rows.push({
    ...rows[0],
    restaurantName: 'Outside',
    restaurantLocation: toPoint(1, 1),
    at: new Date(),
  });
  await AssignmentEvent.insertMany(rows);
  await Restaurant.findByIdAndUpdate(fx.rival.shop.id, { isOpen: false });
  const data = (await snapshot(fx.buyer)).data;
  expect(data.restaurants).toHaveLength(1);
  expect(data.recentLog).toHaveLength(20);
  expect(data.recentLog[0].agentCode).toBe('D23');
  expect(data.recentLog[19].agentCode).toBe('D4');
  expect('restaurantLocation' in data.recentLog[0]).toBe(false);
  await Restaurant.findByIdAndUpdate(fx.shop.id, { status: 'SUSPENDED' });
  expect((await snapshot(fx.admin)).data.restaurants).toHaveLength(0);
  const all = (await call(fx.admin, 'get', '/api/admin/map')).data;
  expect(all.restaurants).toHaveLength(2);
  expect(all.agents).toHaveLength(8);
  expect(all.restaurants[0].status).toBe('SUSPENDED');
}
// Activation time wins over later edits, and an empty active set returns the contract error.
async function demoLocation() {
  await Restaurant.updateMany({}, { $set: { status: 'SUSPENDED' } });
  expect((await call(fx.buyer, 'get', demo, undefined, 404)).error.code).toBe(
    'NO_ACTIVE_RESTAURANTS',
  );
  await Restaurant.findByIdAndUpdate(fx.rival.shop.id, {
    status: 'ACTIVE',
    isOpen: false,
    activatedAt: new Date(2000),
    location: toPoint(1, 1),
  });
  await Restaurant.findByIdAndUpdate(fx.shop.id, {
    status: 'ACTIVE',
    activatedAt: new Date(1000),
  });
  const point = (await call(fx.admin, 'get', demo)).data;
  expect(point.lat === 1 && point.lng === 1).toBe(true);
  await Restaurant.findByIdAndUpdate(fx.rival.shop.id, { location: fx.shop.location });
}
// Watch both subscribed rooms before triggering a write.
function listen(sockets, event) {
  const messages = [];
  for (const socket of sockets)
    messages.push(once(socket, event, { signal: AbortSignal.timeout(3000) }));
  return Promise.all(messages);
}
// Verify the two-second user limit, role room delivery, and free-only removal.
async function notifications() {
  const sockets = [];
  try {
    for (const account of [fx.buyer, fx.admin]) {
      const socket = io(ctx.url, {
        auth: { token: account.token },
        transports: ['websocket'],
        reconnection: false,
      });
      sockets.push(socket);
      await once(socket, 'connect');
    }
    expect((await sockets[0].timeout(2000).emitWithAck('map:join', {})).ok).toBe(true);
    const created = listen(sockets, 'agents:refreshed');
    const result = await call(fx.admin, 'post', spawn, { ...center, count: 3 });
    const agents = result.data.agents;
    expect(agents).toHaveLength(3);
    for (const [message] of await created) expect(message.agents[0].id).toBe(agents[0].id);
    const order = await fixtureOrder('ACCEPTED');
    const offered = await DeliveryAgent.findByIdAndUpdate(
      agents[0].id,
      { status: 'OFFERED', currentOrder: order.id },
      { new: true },
    );
    const status = listen(sockets, 'agent:status');
    publishAgentStatus(offered);
    for (const [message] of await status) expect(message.agent.orderId).toBe(order.id);
    const log = listen(sockets, 'assignment:log');
    const event = await logAssignment({
      order,
      restaurant: fx.shop,
      agent: offered,
      type: 'OFFERED',
      distanceMeters: 100,
    });
    for (const [message] of await log) expect(message.event.id).toBe(event.id);
    expect((await AssignmentEvent.findById(event.id)).orderShortId).toBe(
      order.id.slice(-6).toUpperCase(),
    );
    const moved = listen(sockets, 'agents:refreshed');
    expect((await call(fx.buyer, 'post', refresh, center)).data.agents).toHaveLength(2);
    for (const [message] of await moved) expect(message.agents).toHaveLength(2);
    expect((await call(fx.buyer, 'post', refresh, center, 429)).error.code).toBe(
      'RATE_LIMITED',
    );
    await call(fx.admin, 'post', refresh, center);
    const removed = listen(sockets, 'agents:removed');
    expect((await call(fx.admin, 'delete', clear)).data.deleted).toBe(2);
    for (const [message] of await removed)
      expect(message.ids.sort()).toEqual([agents[1].id, agents[2].id].sort());
    expect((await DeliveryAgent.findById(offered.id)).status).toBe('OFFERED');
  } finally {
    for (const socket of sockets) socket.disconnect();
  }
}
test('role checks and location validation', guards);
test('orders and map requests share agents', ordering);
test('visibility rules, admin overview and twenty most recent local events', history);
test('demo center uses activation time and handles no active restaurants', demoLocation);
test(
  'admin spawn, refresh limits, status, assignment log and cleanup events',
  notifications,
  12000,
);

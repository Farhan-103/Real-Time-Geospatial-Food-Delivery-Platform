// Exercise the real nearest-agent query, competing orders, console decisions and notifications.
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { test, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { ctx, teardown } from './setup.js';
import { fx, prepare, fixtureOrder, call, request } from './orderFixtures.js';
import { Order, DeliveryAgent, AssignmentEvent } from '../src/models/index.js';
import { toPoint } from '../src/utils/geo.js';
import { hasTimer, clearTimers } from '../src/jobs/timers.js';
import { start, search } from '../src/services/assignmentService.js';

beforeAll(prepare, 65000);
afterAll(teardown);
// Isolate agent state between scenarios without touching any developer database.
async function reset() {
  clearTimers();
  await Order.deleteMany({});
  await AssignmentEvent.deleteMany({});
  await DeliveryAgent.deleteMany({});
}
beforeEach(reset);
// Position the first agent near the restaurant and the second nearer the customer.
async function agents() {
  return DeliveryAgent.create([
    { code: 'D1', location: toPoint(0, 0.0011) },
    { code: 'D2', location: toPoint(0, 0.0001) },
  ]);
}
// Send a restaurant action for an order fixture.
function owner(order, action) {
  return call(fx.owner, 'post', '/api/owner/orders/' + order.id + '/' + action, {});
}
// Return the shared console URL for the given offer action.
function offer(order, action) {
  return '/api/delivery/offers/' + order.id + '/' + action;
}
// Fetch the shared delivery console with the seeded test role.
async function tasks() {
  return (await call(fx.delivery, 'get', '/api/delivery/tasks')).data;
}
// Connect one authorized local socket for event checks.
async function connect(actor) {
  const socket = io(ctx.url, {
    auth: { token: actor.token },
    transports: ['websocket'],
    reconnection: false,
  });
  await once(socket, 'connect');
  return socket;
}
// Give a room notification a finite deadline if the handler does not emit.
function notice(socket, event) {
  return once(socket, event, { signal: AbortSignal.timeout(4000) });
}
// Verify the nearest restaurant partner, privacy, stale-card rejection and full delivery.
async function lifecycle() {
  const [first, second] = await agents();
  const order = await fixtureOrder();
  const consoleSocket = await connect(fx.delivery);
  const buyer = await connect(fx.buyer);
  const admin = await connect(fx.admin);
  const leaked = [];
  // Record unexpected delivery offers without copying any private payload.
  function leak() {
    leaked.push(true);
  }
  buyer.on('offer:new', leak);
  admin.on('offer:new', leak);
  try {
    const offered = notice(consoleSocket, 'offer:new');
    const searching = notice(admin, 'order:assignment-state');
    const accepted = await owner(order, 'accept');
    expect(accepted.data.assignment.state).toBe('OFFERED');
    expect((await searching)[0].state).toBe('SEARCHING');
    const card = (await offered)[0].offer;
    expect(card.agentId).toBe(first.id);
    expect(card.distanceMeters).toBeLessThan(15);
    expect(Object.keys(card).sort()).toEqual([
      'agentCode',
      'agentId',
      'distanceMeters',
      'expiresAt',
      'itemsCount',
      'orderId',
      'restaurant',
      'shortId',
      'totalAmount',
    ]);
    expect(Object.keys(card.restaurant).sort()).toEqual(['id', 'name']);
    expect((await tasks()).offers[0].agentId).toBe(first.id);
    const old = { agentId: first.id, expiresAt: card.expiresAt };
    const removed = notice(consoleSocket, 'offer:expired');
    await call(fx.delivery, 'post', offer(order, 'decline'), old);
    expect((await removed)[0].reason).toBe('DECLINED');
    expect((await tasks()).offers[0].agentId).toBe(second.id);
    expect((await DeliveryAgent.findById(first.id)).status).toBe('FREE');
    await call(fx.delivery, 'post', offer(order, 'accept'), old, 409);
    const partner = notice(buyer, 'order:partner-assigned');
    const taken = notice(consoleSocket, 'offer:expired');
    const results = await Promise.all([
      request(fx.delivery, 'post', offer(order, 'accept'), {}),
      request(fx.delivery, 'post', offer(order, 'accept'), {}),
    ]);
    expect([results[0].status, results[1].status].sort()).toEqual([200, 409]);
    for (const response of results)
      if (response.status === 409) expect(response.body.error.code).toBe('OFFER_EXPIRED');
    expect((await partner)[0].agent.code).toBe('D2');
    expect((await taken)[0].reason).toBe('TAKEN');
    expect(hasTimer(order.id)).toBe(false);
    const active = await tasks();
    expect(active.offers).toHaveLength(0);
    expect(active.active[0].addressText).toBe('Test Street');
    expect('deliveryLocation' in active.active[0]).toBe(false);
    expect(
      (await consoleSocket.timeout(2000).emitWithAck('order:track', { orderId: order.id })).ok,
    ).toBe(true);
    const path = '/api/delivery/orders/' + order.id;
    await call(fx.delivery, 'post', path + '/pickup', {}, 409);
    await call(fx.delivery, 'post', path + '/deliver', {}, 409);
    await owner(order, 'preparing');
    await owner(order, 'ready');
    await call(fx.delivery, 'post', path + '/pickup', {});
    await call(fx.delivery, 'post', path + '/pickup', {}, 409);
    await call(fx.delivery, 'post', path + '/deliver', {});
    await call(fx.delivery, 'post', path + '/deliver', {}, 409);
    expect((await Order.findById(order.id)).status).toBe('DELIVERED');
    expect((await tasks()).active).toHaveLength(0);
    expect((await DeliveryAgent.findById(second.id)).currentOrder).toBeNull();
    expect(await AssignmentEvent.countDocuments({ type: 'DELIVERED' })).toBe(1);
    expect(ctx.io.sockets.sockets.get(consoleSocket.id).rooms.has('order:' + order.id)).toBe(
      false,
    );
    expect(leaked).toHaveLength(0);
  } finally {
    consoleSocket.disconnect();
    buyer.disconnect();
    admin.disconnect();
  }
}
// Simultaneous acceptance of two different orders may reserve one agent only once.
async function race() {
  const agent = await DeliveryAgent.create({ code: 'D1', location: toPoint(0, 0) });
  const a = await fixtureOrder(),
    b = await fixtureOrder();
  await Promise.all([owner(a, 'accept'), owner(b, 'accept')]);
  expect(await Order.countDocuments({ 'assignment.pendingAgent': agent.id })).toBe(1);
  expect(await Order.countDocuments({ 'assignment.state': 'SEARCHING' })).toBe(1);
  expect(await AssignmentEvent.countDocuments({ type: 'OFFERED' })).toBe(1);
}
// Verify both cancellation paths and the corresponding console notification.
async function cancel() {
  const socket = await connect(fx.delivery);
  try {
    await agents();
    for (const busy of [false, true]) {
      const order = await fixtureOrder();
      await owner(order, 'accept');
      if (busy) await call(fx.delivery, 'post', offer(order, 'accept'), {});
      const removed = notice(socket, busy ? 'task:removed' : 'offer:expired');
      await call(fx.buyer, 'post', '/api/orders/' + order.id + '/cancel', {});
      const message = (await removed)[0];
      expect(message.orderId).toBe(order.id);
      if (!busy) expect(message.reason).toBe('CANCELLED');
      expect(await DeliveryAgent.countDocuments({ status: 'FREE' })).toBe(2);
      expect(hasTimer(order.id)).toBe(false);
      expect(
        await AssignmentEvent.countDocuments({ order: order.id, type: 'CANCELLED' }),
      ).toBe(1);
      await call(fx.delivery, 'post', offer(order, 'accept'), {}, 409);
    }
  } finally {
    socket.disconnect();
  }
}
// Show that exhausted orders can only be restarted by an administrator.
async function exhaustion() {
  const order = await fixtureOrder('READY');
  const path = '/api/admin/orders/' + order.id + '/reassign';
  await call(fx.delivery, 'post', '/api/delivery/orders/' + order.id + '/pickup', {}, 409);
  await call(fx.buyer, 'get', '/api/delivery/tasks', undefined, 403);
  await call(fx.admin, 'post', path, {}, 409);
  const socket = await connect(fx.admin);
  try {
    const states = [];
    // Keep only the state strings from the admin notification.
    function track(data) {
      states.push(data.state);
    }
    socket.on('order:assignment-state', track);
    const saved = await start(order.id, { ...ctx.env, MAX_ASSIGN_RETRIES: 1 });
    expect(saved.assignment.state).toBe('NO_AGENT');
    expect(await AssignmentEvent.countDocuments({ type: 'NO_AGENT' })).toBe(1);
    await call(fx.delivery, 'post', path, {}, 403);
    await agents();
    const result = await call(fx.admin, 'post', path, {});
    expect(result.data.assignment.state).toBe('OFFERED');
    expect(states).toContain('NO_AGENT');
  } finally {
    socket.disconnect();
  }
}
test('nearest first, decline, parallel acceptance, pickup and delivery', lifecycle, 15000);
test('one agent cannot hold two offers', race);
test('cancellation releases offered and busy agents', cancel);
test('admin-only reassignment and pickup guard', exhaustion);

// Simulate a cancellation between reading an order and attaching the reserved agent.
async function lostReservation() {
  const order = await fixtureOrder('ACCEPTED', {
    assignment: { state: 'SEARCHING', round: 1 },
  });
  await agents();
  await Order.updateOne({ _id: order.id }, { $set: { status: 'CANCELLED' } });
  const result = await search(order, ctx.env);
  expect(result).toBeNull();
  expect(await DeliveryAgent.countDocuments({ status: 'FREE', currentOrder: null })).toBe(2);
  expect(hasTimer(order.id)).toBe(false);
  expect(await AssignmentEvent.countDocuments({ type: 'OFFERED' })).toBe(0);
}
test('cancelled search releases its reservation without publishing an offer', lostReservation);

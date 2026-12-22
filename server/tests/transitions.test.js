// Verify atomic order actions, sweeper timing and Socket.io room isolation.
import { test, beforeAll, afterAll, expect } from 'vitest';
import { once, EventEmitter } from 'node:events';
import { io } from 'socket.io-client';
import { ctx, teardown } from './setup.js';
import { fx, prepare, call, request, cart, fixtureOrder } from './orderFixtures.js';
import { Order } from '../src/models/Order.js';
import { startSweeper, sweep } from '../src/jobs/sweeper.js';
beforeAll(prepare, 65000);
afterAll(teardown);

// Build the owner action URL for one test order.
function route(id, action) {
  return '/api/owner/orders/' + id + '/' + action;
}
// Check status history, wrong owners, skipped steps and simultaneous decisions.
async function transitions() {
  const order = await fixtureOrder();
  const accept = route(order.id, 'accept');
  await call(fx.rival, 'post', accept, {}, 403);
  await call(fx.buyer, 'post', accept, {}, 403);
  await call(fx.owner, 'post', route(order.id, 'ready'), {}, 409);
  const results = await Promise.all([
    request(fx.owner, 'post', accept, {}),
    request(fx.owner, 'post', accept, {}),
  ]);
  expect([results[0].status, results[1].status].sort()).toEqual([200, 409]);
  expect((await Order.findById(order.id)).assignment.state).toBe('SEARCHING');
  await call(fx.owner, 'post', route(order.id, 'reject'), {}, 409);
  await call(fx.owner, 'post', route(order.id, 'preparing'), {});
  await call(fx.buyer, 'post', '/api/orders/' + order.id + '/cancel', {}, 409);
  const ready = await call(fx.owner, 'post', route(order.id, 'ready'), {});
  expect(ready.data.status).toBe('READY');
  expect(ready.data.statusHistory).toHaveLength(3);
  await call(fx.owner, 'post', route(order.id, 'ready'), {}, 409);
  const rejected = await fixtureOrder();
  const decision = await call(fx.owner, 'post', route(rejected.id, 'reject'), {
    reason: 'Closed',
  });
  expect(decision.data.status).toBe('REJECTED');
  expect(decision.data.cancelReason).toBe('Closed');
  await call(fx.owner, 'post', route(rejected.id, 'accept'), {}, 409);
}
// Only the customer can cancel before preparation starts.
async function cancellations() {
  for (const status of ['PLACED', 'ACCEPTED']) {
    const order = await fixtureOrder(status);
    const url = '/api/orders/' + order.id + '/cancel';
    await call(fx.other, 'post', url, {}, 403);
    const cancelled = await call(fx.buyer, 'post', url, {});
    expect(cancelled.data.status).toBe('CANCELLED');
    expect(cancelled.data.statusHistory[0].by).toBe('user');
    expect((await call(fx.buyer, 'post', url, {}, 409)).error.code).toBe('INVALID_TRANSITION');
    await call(fx.owner, 'post', route(order.id, 'accept'), {}, 409);
  }
}
// Register real local clients and collect only expected room messages.
async function events() {
  const sockets = [];
  const stray = [];
  // Record unexpected notifications without retaining the order payload.
  function unexpected() {
    stray.push(true);
  }
  try {
    for (const account of [fx.buyer, fx.owner, fx.other, fx.rival, fx.admin]) {
      const socket = io(ctx.url, {
        auth: { token: account.token },
        transports: ['websocket'],
        reconnection: false,
      });
      sockets.push(socket);
      await once(socket, 'connect');
    }
    const [buyer, owner, other, rival, admin] = sockets;
    for (const socket of [other, rival]) {
      socket.on('order:new', unexpected);
      socket.on('order:status', unexpected);
    }
    const incoming = once(owner, 'order:new', { signal: AbortSignal.timeout(2500) });
    const placed = await call(fx.buyer, 'post', '/api/orders', cart(), 201);
    const [message] = await incoming;
    expect(message.order.id).toBe(placed.data.id);
    expect(message.order.customerName).toBe('Buyer');
    expect(
      'addressText' in message.order ||
        'addressNote' in message.order ||
        'deliveryLocation' in message.order ||
        'location' in message.order.restaurant,
    ).toBe(false);
    const payload = { orderId: placed.data.id };
    expect((await other.timeout(1500).emitWithAck('order:track', payload)).ok).toBe(false);
    expect((await admin.timeout(1500).emitWithAck('order:track', payload)).ok).toBe(true);
    const notices = [];
    for (const socket of [buyer, owner, admin])
      notices.push(once(socket, 'order:status', { signal: AbortSignal.timeout(2500) }));
    await call(fx.owner, 'post', route(payload.orderId, 'accept'), {});
    for (const [notice] of await Promise.all(notices)) {
      expect(notice).toEqual({
        orderId: payload.orderId,
        status: 'ACCEPTED',
        at: expect.any(String),
      });
    }
    expect(stray).toHaveLength(0);
  } finally {
    for (const socket of sockets) socket.disconnect();
  }
}
// A short real interval must expire only unanswered orders and stop on close.
async function autoCancel() {
  const server = new EventEmitter();
  const socket = io(ctx.url, {
    auth: { token: fx.buyer.token },
    transports: ['websocket'],
    reconnection: false,
  });
  try {
    await once(socket, 'connect');
    const stale = await fixtureOrder();
    const accepted = await fixtureOrder('ACCEPTED');
    const env = {
      ...ctx.env,
      SWEEP_INTERVAL_SECONDS: 0.025,
      ORDER_ACCEPT_TIMEOUT_MINUTES: 0.002,
    };
    expect(await sweep(env, stale.createdAt.getTime())).toBe(0);
    const notice = once(socket, 'order:status', { signal: AbortSignal.timeout(3000) });
    startSweeper(server, env);
    const [change] = await notice;
    expect(change.orderId).toBe(stale.id);
    const saved = await Order.findById(stale.id);
    expect(saved.status).toBe('CANCELLED');
    expect(saved.cancelReason).toBe('RESTAURANT_NO_RESPONSE');
    expect(saved.statusHistory[0].by).toBe('system');
    expect((await Order.findById(accepted.id)).status).toBe('ACCEPTED');
  } finally {
    server.emit('close');
    socket.disconnect();
  }
}
test('one acceptance wins and owner transitions cannot skip states', transitions);
test('customer cancellation rules', cancellations);
test('new order and status notifications stay in authorized rooms', events);
test('short sweeper timeout cancels only stale placed orders', autoCancel);

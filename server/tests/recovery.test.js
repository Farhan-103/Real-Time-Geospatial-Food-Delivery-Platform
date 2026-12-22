// Run short assignment deadlines and restart a real local HTTP server over the same database.
import { test, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { Types } from 'mongoose';
import { ctx, teardown } from './setup.js';
import { fx, prepare, fixtureOrder, call } from './orderFixtures.js';
import { DeliveryAgent, AssignmentEvent, Order } from '../src/models/index.js';
import { toPoint } from '../src/utils/geo.js';
import { start, declineOffer } from '../src/services/assignmentService.js';
import { clearTimers, hasTimer, withOrder } from '../src/jobs/timers.js';
import { sweep } from '../src/jobs/sweeper.js';
import { start as boot } from '../src/start.js';

beforeAll(prepare, 65000);
afterAll(teardown);
// Remove only temporary test data and deadlines between independent cases.
async function reset() {
  clearTimers();
  await Order.deleteMany({});
  await DeliveryAgent.deleteMany({});
  await AssignmentEvent.deleteMany({});
}
beforeEach(reset);
// Prepare an agent with a specific persisted state and optional order reference.
function agent(code, status = 'FREE', currentOrder = null, lng = 0.001) {
  return DeliveryAgent.create({ code, status, currentOrder, location: toPoint(0, lng) });
}
// Listen for delivery notices instead of polling the database for state changes.
async function consoleClient() {
  const socket = io(ctx.url, {
    auth: { token: fx.delivery.token },
    transports: ['websocket'],
    reconnection: false,
  });
  await once(socket, 'connect');
  return socket;
}
// Stop waiting if a timer fails to notify the console.
function notice(socket, name) {
  return once(socket, name, { signal: AbortSignal.timeout(5000) });
}
// The first deadline must release its agent and send the next offer.
async function timeout() {
  const socket = await consoleClient();
  try {
    const order = await fixtureOrder('ACCEPTED');
    const first = await agent('D1');
    const next = await agent('D2', 'FREE', null, 0.002);
    const original = notice(socket, 'offer:new');
    const expired = notice(socket, 'offer:expired');
    await withOrder(
      order.id,
      start.bind(null, order.id, { ...ctx.env, OFFER_TIMEOUT_SECONDS: 0.8 }),
    );
    expect((await original)[0].offer.agentId).toBe(first.id);
    const replacement = notice(socket, 'offer:new');
    expect((await expired)[0]).toMatchObject({ agentId: first.id, reason: 'TIMEOUT' });
    expect((await replacement)[0].offer.agentId).toBe(next.id);
    expect((await DeliveryAgent.findById(first.id)).status).toBe('FREE');
    expect(await AssignmentEvent.countDocuments({ type: 'TIMEOUT' })).toBe(1);
    await call(fx.buyer, 'post', '/api/orders/' + order.id + '/cancel', {});
  } finally {
    socket.disconnect();
  }
}
// One full round clears its exclusions. Old deadlines cannot accept a repeat offer.
async function retry() {
  const order = await fixtureOrder('ACCEPTED');
  const only = await agent('D1');
  const env = { ...ctx.env, ASSIGN_RETRY_DELAY_SECONDS: 0.4, MAX_ASSIGN_RETRIES: 2 };
  const first = await start(order.id, env);
  const socket = await consoleClient();
  try {
    const repeated = notice(socket, 'offer:new');
    const queued = await declineOffer(
      order.id,
      only.id,
      first.assignment.offerExpiresAt,
      'DECLINED',
      env,
    );
    expect(queued.assignment.round).toBe(2);
    expect(queued.assignment.declinedAgents).toHaveLength(0);
    expect(hasTimer(order.id)).toBe(true);
    const card = (await repeated)[0].offer;
    expect(card.agentId).toBe(only.id);
    expect(Date.parse(card.expiresAt)).toBeGreaterThanOrEqual(
      queued.assignment.nextRetryAt.getTime() + env.OFFER_TIMEOUT_SECONDS * 1000,
    );
    await call(
      fx.delivery,
      'post',
      '/api/delivery/offers/' + order.id + '/accept',
      { agentId: only.id, expiresAt: first.assignment.offerExpiresAt.toISOString() },
      409,
    );
    const final = await declineOffer(
      order.id,
      only.id,
      new Date(card.expiresAt),
      'DECLINED',
      env,
    );
    expect(final.assignment.state).toBe('NO_AGENT');
    expect(hasTimer(order.id)).toBe(false);
  } finally {
    socket.disconnect();
  }
}
// Save a pending offer without registering an in-memory timer.
async function offer(code, expires) {
  const order = await fixtureOrder('PREPARING');
  const reserved = await agent(code, 'OFFERED', order.id);
  order.assignment = {
    state: 'OFFERED',
    pendingAgent: reserved.id,
    offerExpiresAt: expires,
    round: 1,
  };
  await order.save();
  return order;
}
// Exercise sweeper fallback for a lost expiry timer and an overdue retry.
async function overdue() {
  const order = await offer('D1', new Date(Date.now() - 1000));
  await call(fx.delivery, 'post', '/api/delivery/offers/' + order.id + '/accept', {}, 409);
  const retry = await fixtureOrder('READY', {
    assignment: { state: 'SEARCHING', nextRetryAt: new Date(0), round: 2 },
  });
  await sweep({ ...ctx.env, MAX_ASSIGN_RETRIES: 1 });
  expect((await Order.findById(order.id)).assignment.state).toBe('NO_AGENT');
  expect((await Order.findById(retry.id)).assignment.state).toBe('OFFERED');
  expect(hasTimer(retry.id)).toBe(true);
}
// Restart over existing orders, including interrupted acceptance and orphaned reservations.
async function restart() {
  const later = new Date(Date.now() + 60000);
  const future = await offer('D1', later);
  const past = await offer('D2', new Date(0));
  const queued = await fixtureOrder('ACCEPTED', {
    assignment: { state: 'SEARCHING', round: 2, nextRetryAt: later },
  });
  const finished = await fixtureOrder('DELIVERED');
  const assigned = await fixtureOrder('READY');
  const partner = await agent('D3', 'OFFERED', assigned.id);
  assigned.assignment = { state: 'ASSIGNED', assignedAgent: partner.id };
  await assigned.save();
  // Far-away orphans cannot immediately be reused by the due retry.
  await agent('D4', 'OFFERED', new Types.ObjectId(), 1);
  await agent('D5', 'BUSY', finished.id, 1);
  await agent('D6', 'BUSY', assigned.id, 1);
  const stale = await fixtureOrder('PLACED', { createdAt: new Date(0) });
  await ctx.io.close();
  const server = await boot(ctx.env, 0);
  try {
    expect(hasTimer(future.id)).toBe(true);
    expect(hasTimer(queued.id)).toBe(true);
    expect((await Order.findById(past.id)).assignment.state).toBe('SEARCHING');
    expect(hasTimer(past.id)).toBe(true);
    expect(await AssignmentEvent.countDocuments({ order: past.id, type: 'TIMEOUT' })).toBe(1);
    expect((await DeliveryAgent.findById(partner.id)).status).toBe('BUSY');
    expect(
      await DeliveryAgent.countDocuments({
        code: { $in: ['D4', 'D5', 'D6'] },
        status: 'FREE',
        currentOrder: null,
      }),
    ).toBe(3);
    expect((await Order.findById(stale.id)).status).toBe('CANCELLED');
  } finally {
    await server.io.close();
  }
  expect(hasTimer(future.id)).toBe(false);
}
test('timeout advances to the next agent', timeout, 10000);
test('round retry clears exclusions and rejects stale card', retry, 10000);
test('sweeper replaces missing callbacks', overdue);
test(
  'restart restores deadlines, releases orphans and repairs interrupted acceptance',
  restart,
  15000,
);

// Exercise agent creation, eviction and refresh against MongoDB's real geo index.
import { afterAll, beforeAll, beforeEach, test, expect } from 'vitest';
import { ctx, setup, teardown } from './setup.js';
import { Counter, DeliveryAgent } from '../src/models/index.js';
import { boxFromCenter, isPointInBox, fromPoint, toPoint } from '../src/utils/geo.js';
import {
  ensureAgents,
  spawnAgents,
  refreshAgents,
  clearAgents,
} from '../src/services/agentService.js';

const box = boxFromCenter(5, 25, 2);
const outside = boxFromCenter(10, 20, 2);
beforeAll(setup, 65000);
afterAll(teardown);
// Clear only this suite's disposable database between scenarios.
async function reset() {
  await DeliveryAgent.deleteMany({});
  await Counter.deleteMany({});
}
beforeEach(reset);
// Check that all simultaneous callers receive the same full set of agents.
async function concurrent() {
  const requests = [];
  for (let i = 0; i < 10; i++) requests.push(ensureAgents(box, ctx.env));
  const snapshots = await Promise.all(requests);
  const ids = new Set();
  for (const agents of snapshots) {
    expect(agents).toHaveLength(ctx.env.AGENTS_PER_AREA);
    for (const agent of agents) {
      ids.add(agent.id);
      expect(agent.status).toBe('FREE');
      expect(agent.orderId).toBeNull();
      expect(isPointInBox(agent.location.lat, agent.location.lng, box)).toBe(true);
    }
  }
  expect(ids.size).toBe(8);
  expect(await DeliveryAgent.countDocuments({ isDemo: true })).toBe(8);
  expect((await Counter.findOne()).seq).toBe(8);
  const extra = await spawnAgents(box, ctx.env, 2);
  expect(extra[0].code).toBe('D9');
  expect(await ensureAgents(box, ctx.env)).toHaveLength(10);
  await clearAgents();
  expect((await spawnAgents(box, ctx.env, 1))[0].code).toBe('D11');
}
// Cap pressure should remove the oldest eligible agent while preserving busy agents and locals.
async function cap() {
  const env = { ...ctx.env, AGENTS_GLOBAL_CAP: 6 };
  const distant = await spawnAgents(outside, env, 5);
  await DeliveryAgent.findByIdAndUpdate(distant[0].id, { status: 'BUSY' });
  await DeliveryAgent.findByIdAndUpdate(distant[1].id, { status: 'OFFERED' });
  const [local] = await spawnAgents(box, env, 1);
  expect(await ensureAgents(box, env, 2)).toHaveLength(2);
  expect(await DeliveryAgent.exists({ _id: distant[2].id })).toBeNull();
  expect(Boolean(await DeliveryAgent.exists({ _id: distant[3].id }))).toBe(true);
  const filled = await ensureAgents(box, env, 8);
  expect(filled).toHaveLength(4);
  expect(await DeliveryAgent.countDocuments()).toBe(6);
  expect(Boolean(await DeliveryAgent.exists({ _id: local.id }))).toBe(true);
  expect(await clearAgents()).toBe(4);
  expect(await DeliveryAgent.countDocuments()).toBe(2);
  expect(await DeliveryAgent.countDocuments({ status: 'FREE' })).toBe(0);
}
// Ensure refresh moves free local agents only and keeps codes and positions valid.
async function refresh() {
  const agents = await spawnAgents(box, ctx.env, 4);
  const [remote] = await spawnAgents(outside, ctx.env, 1);
  await DeliveryAgent.findByIdAndUpdate(agents[0].id, { status: 'OFFERED' });
  await DeliveryAgent.findByIdAndUpdate(agents[1].id, { status: 'BUSY' });
  const changed = await refreshAgents(box);
  expect(changed).toHaveLength(2);
  for (const agent of changed) {
    expect(['D3', 'D4']).toContain(agent.code);
    expect(isPointInBox(agent.location.lat, agent.location.lng, box)).toBe(true);
    const previous = agents[Number(agent.code.slice(1)) - 1].location;
    expect(previous.lat !== agent.location.lat || previous.lng !== agent.location.lng).toBe(
      true,
    );
  }
  for (const agent of [agents[0], agents[1], remote]) {
    const point = fromPoint((await DeliveryAgent.findById(agent.id)).location);
    expect(point.lat === agent.location.lat && point.lng === agent.location.lng).toBe(true);
  }
}
// A partially overlapping area must count its existing agent even when it is offered.
async function overlap() {
  await DeliveryAgent.create({ code: 'D99', status: 'OFFERED', location: toPoint(5, 25) });
  const env = { ...ctx.env, AGENTS_PER_AREA: 2 };
  const result = await ensureAgents(box, env);
  expect(result).toHaveLength(2);
  expect(await DeliveryAgent.countDocuments({ status: 'FREE' })).toBe(1);
}
test('concurrent fills share a pool and codes increase across deletion', concurrent);
test('cap evicts oldest outside free agents and limits spawn', cap);
test('refresh never moves offered, busy or outside agents', refresh);
test('existing offered agents count toward the target', overlap);

// Two overlapping maps must both retain the shared agent without allocating a duplicate.
async function sharedArea() {
  const adjacent = boxFromCenter(5, 25.005, 2);
  const env = { ...ctx.env, AGENTS_PER_AREA: 1 };
  await DeliveryAgent.create({ code: 'D90', status: 'BUSY', location: toPoint(5, 25) });
  const [left, right] = await Promise.all([
    ensureAgents(box, env),
    ensureAgents(adjacent, env),
  ]);
  expect(left[0].id).toBe(right[0].id);
  expect(await DeliveryAgent.countDocuments()).toBe(1);
}
test('overlapping requests share a busy agent', sharedArea);

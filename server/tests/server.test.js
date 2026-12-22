// Run independent Phase 1 checks on a disposable local database.
import { beforeAll, afterAll, test, expect } from 'vitest';
import { setup, teardown } from './setup.js';
import {
  lifecycle,
  access,
  gate,
  errors,
  limits,
  seed,
  validateRegistration,
} from './http.js';
import { invalid, rooms } from './rooms.js';
import * as models from '../src/models/index.js';
import { syncIndexes } from '../src/config/db.js';

// Verify all collections initialize and key indexes exist in MongoDB.
async function indexes() {
  await syncIndexes();
  expect(Object.keys(models)).toHaveLength(11);
  const indexes = await models.Restaurant.collection.indexes();
  const keys = [];
  for (const index of indexes) keys.push(index.key);
  expect(keys).toContainEqual({ status: 1, isOpen: 1, location: '2dsphere' });
  const cache = await models.GeoCache.collection.indexes();
  expect(cache).toContainEqual(expect.objectContaining({ expireAfterSeconds: 0 }));
  const agent = new models.DeliveryAgent({
    code: 'D1',
    location: { type: 'Point', coordinates: [0, 91] },
  });
  expect(Boolean(agent.validateSync())).toBe(true);
}
beforeAll(setup, 65000);
afterAll(teardown, 20000);
test('creates schema indexes and rejects invalid points', indexes);
test('health and JSON errors', errors);
test('registration and password rotation', lifecycle);
test('expired tokens, role changes and deactivation', access);
test('password gate and owner checks', gate);
test('global and login rate limits', limits);
test('seed idempotency, logins and reset', seed);
test('invalid socket handshakes', invalid);
test('private rooms, map and order isolation', rooms, 15000);
test('rejects invalid registration and limits browser origins', validateRegistration);

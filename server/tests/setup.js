// Provide one isolated local MongoDB and real server for Phase 1 checks.
import { MongoMemoryServer } from 'mongodb-memory-server';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Router } from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { start } from '../src/start.js';
import { validateEnv } from '../src/config/env.js';
import { auth } from '../src/middleware/auth.js';
import { requireRole } from '../src/middleware/requireRole.js';
import { requireOwnership } from '../src/middleware/requireOwnership.js';
import { mustChangePasswordGate } from '../src/middleware/mustChangePasswordGate.js';
import { Restaurant } from '../src/models/Restaurant.js';
import { makePassword } from '../src/utils/passwords.js';
let db, io, dir;
export const ctx = {};

// Return the actual owner id from the database for the test route.
async function owner(req) {
  return (await Restaurant.findById(req.params.id))?.owner;
}
// Return success only if every test guard passed.
function ok(req, res) {
  res.json({ data: { ok: true } });
}
// Simulate an unexpected exception for the JSON error test.
function fail() {
  throw new Error('private test detail');
}
// Start the server with extra probes that never appear in the production app.
export function setup() {
  return setupWithDeadline(60);
}
// Use a custom offer duration only for tests that need to observe expiration.
export async function setupWithDeadline(offerSeconds) {
  process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';
  db = await MongoMemoryServer.create({ instance: { launchTimeout: 45000 } });
  dir = mkdtempSync(join(tmpdir(), 'food-test-'));
  ctx.file = join(dir, 'credentials.txt');
  ctx.env = validateEnv({
    NODE_ENV: 'test',
    OFFER_TIMEOUT_SECONDS: offerSeconds,
    MONGO_URI: db.getUri(),
    MONGO_DB_NAME: 'phase1',
    BCRYPT_ROUNDS: 4,
    JWT_SECRET: randomBytes(32).toString('hex'),
    NOMINATIM_USER_AGENT: 'Test (test@example.org)',
  });
  const probes = Router();
  probes.get('/fail', fail);
  probes.get('/admin', auth, mustChangePasswordGate, requireRole('admin'), ok);
  probes.get(
    '/owner/:id',
    auth,
    mustChangePasswordGate,
    requireRole('restaurant'),
    requireOwnership(owner),
    ok,
  );
  const server = await start(ctx.env, 0, probes);
  io = server.io;
  ctx.io = io;
  ctx.url = 'http://localhost:' + server.http.address().port;
  ctx.api = request(ctx.url);
}
// Stop every resource even if some tests failed.
export async function teardown() {
  await io?.close();
  await mongoose.disconnect();
  await db?.stop();
  if (dir) rmSync(dir, { recursive: true });
}
// Create a test customer and keep its private login details in memory.
export async function customer(label) {
  const body = {
    email: label + '@example.org',
    name: label,
    password: makePassword(),
    role: 'admin',
  };
  const response = await ctx.api.post('/api/auth/register').send(body);
  expectStatus(response, 201);
  return { ...response.body.data, body };
}
// Report only HTTP status on failure so credentials never enter test diagnostics.
export function expectStatus(response, status) {
  if (response.status !== status)
    throw new Error('Expected HTTP ' + status + ' but got ' + response.status);
}

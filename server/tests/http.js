// Exercise the published API and test-only permission probes.
import { expect } from 'vitest';
import jwt from 'jsonwebtoken';
import { readFileSync } from 'node:fs';
import { createApp } from '../src/app.js';
import request from 'supertest';
import { ctx, customer, expectStatus } from './setup.js';
import { User, Restaurant } from '../src/models/index.js';
import { makePassword } from '../src/utils/passwords.js';
import { seedAccounts } from '../src/services/seedService.js';

// Check registration, role stripping, public shape, duplicate email and password rotation.
export async function lifecycle() {
  const { user, token, body } = await customer('Customer');
  expect(user.role).toBe('user');
  expect(user.email).toBe(body.email.toLowerCase());
  expect(Object.keys(user).sort()).toEqual([
    'email',
    'id',
    'mustChangePassword',
    'name',
    'role',
  ]);
  expectStatus(await ctx.api.post('/api/auth/register').send(body), 409);
  const me = await ctx.api.get('/api/auth/me').auth(token, { type: 'bearer' });
  expect(me.body.data.user).toEqual(user);
  const newPassword = makePassword();
  const change = await ctx.api
    .post('/api/auth/change-password')
    .auth(token, { type: 'bearer' })
    .send({ currentPassword: body.password, newPassword });
  expect(change.body.data.ok).toBe(true);
  const old = await ctx.api.post('/api/auth/login').send(body);
  expect(old.body.error.code).toBe('INVALID_CREDENTIALS');
  expectStatus(
    await ctx.api.post('/api/auth/login').send({ ...body, password: newPassword }),
    200,
  );
}
// Check token expiry, missing credentials, inactive accounts and changed roles.
export async function access() {
  const { token, user, body } = await customer('Access');
  const expired = jwt.sign({ sub: user.id }, ctx.env.JWT_SECRET, { expiresIn: -1 });
  expectStatus(await ctx.api.get('/api/auth/me'), 401);
  for (const bad of [expired, makePassword()]) {
    const response = await ctx.api.get('/api/auth/me').auth(bad, { type: 'bearer' });
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  }
  expectStatus(await ctx.api.get('/admin').auth(token, { type: 'bearer' }), 403);
  await User.findByIdAndUpdate(user.id, { role: 'admin' });
  expectStatus(await ctx.api.get('/admin').auth(token, { type: 'bearer' }), 200);
  await User.findByIdAndUpdate(user.id, { isActive: false });
  expectStatus(await ctx.api.get('/api/auth/me').auth(token, { type: 'bearer' }), 401);
  expectStatus(await ctx.api.post('/api/auth/login').send(body), 401);
}
// Check both exceptions to the gate and enforce restaurant ownership.
export async function gate() {
  const { user, token, body } = await customer('Owner');
  const other = await customer('Other');
  await User.findByIdAndUpdate(user.id, { role: 'restaurant', mustChangePassword: true });
  const restaurant = await Restaurant.create({
    name: 'Demo',
    osmType: 'node',
    osmId: 1,
    location: { type: 'Point', coordinates: [0, 0] },
    owner: user.id,
  });
  const path = '/owner/' + restaurant.id;
  const denied = await ctx.api.get(path).auth(token, { type: 'bearer' });
  expect(denied.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
  expectStatus(await ctx.api.get('/api/auth/me').auth(token, { type: 'bearer' }), 200);
  expectStatus(
    await ctx.api
      .post('/api/auth/change-password')
      .auth(token, { type: 'bearer' })
      .send({ currentPassword: body.password, newPassword: makePassword() }),
    200,
  );
  expectStatus(await ctx.api.get(path).auth(token, { type: 'bearer' }), 200);
  await User.findByIdAndUpdate(other.user.id, { role: 'restaurant' });
  expectStatus(await ctx.api.get(path).auth(other.token, { type: 'bearer' }), 403);
}
// Verify health, CORS, bad input handling, size limits and hidden errors.
export async function errors() {
  const health = await ctx.api.get('/api/health').set('Origin', ctx.env.CLIENT_ORIGIN);
  expect(health.body.data.status).toBe('ok');
  expect(new Date(health.body.data.time).toISOString()).toBe(health.body.data.time);
  expect(health.headers['access-control-allow-origin']).toBe(ctx.env.CLIENT_ORIGIN);
  expect(health.headers['x-content-type-options']).toBe('nosniff');
  expect((await ctx.api.get('/missing')).body.error.code).toBe('NOT_FOUND');
  expect((await ctx.api.get('/fail')).body.error).toEqual({
    code: 'INTERNAL',
    message: 'Internal server error',
  });
  expectStatus(await ctx.api.get('/api/health?bad.key=a'), 400);
  for (const input of [
    { nested: [{ $bad: 1 }] },
    { name: 'x' },
    { note: 'a'.repeat(103000) },
    '{',
  ]) {
    const response = await ctx.api.post('/api/auth/register').type('json').send(input);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  }
}
// Test the login and global windows without consuming other test counters.
export async function limits() {
  const api = request(createApp({ ...ctx.env, RATE_LIMIT_MAX: 11 }));
  for (let i = 0; i < 10; i++) expectStatus(await api.post('/api/auth/login').send({}), 400);
  expect((await api.post('/api/auth/login').send({})).body.error.code).toBe('RATE_LIMITED');
  expectStatus(await api.get('/api/health'), 429);
}
// Check stored credentials by logging in before and after a repeat seed.
export async function seed() {
  expect(await seedAccounts(ctx.env, false, ctx.file)).toBe(2);
  const original = readFileSync(ctx.file, 'utf8');
  expect(await seedAccounts(ctx.env, false, ctx.file)).toBe(0);
  expect(readFileSync(ctx.file, 'utf8') === original).toBe(true);
  for (const [role, body] of Object.entries(JSON.parse(original))) {
    const response = await ctx.api.post('/api/auth/login').send(body);
    expectStatus(response, 200);
    expect(response.body.data.user.role).toBe(role);
  }
  expect(await seedAccounts(ctx.env, true, ctx.file)).toBe(2);
  expect(readFileSync(ctx.file, 'utf8') === original).toBe(false);
}

// Check rejected sign-up inputs and an unapproved browser origin.
export async function validateRegistration() {
  const body = { email: 'test@example.org', name: 'Test', password: makePassword() };
  for (const changes of [
    { name: ' ' },
    { email: 'bad' },
    { password: makePassword().slice(0, 6) },
    { password: makePassword().repeat(3) },
  ]) {
    const response = await ctx.api.post('/api/auth/register').send({ ...body, ...changes });
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  }
  const result = await ctx.api.get('/api/health').set('Origin', 'http://localhost:5174');
  expect(result.headers['access-control-allow-origin']).toBeUndefined();
}

// Check public submissions, admin decisions and one-time credentials with real MongoDB.
import { beforeAll, afterAll, test, expect, vi } from 'vitest';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import request from 'supertest';
import { setup, teardown, ctx, customer, expectStatus } from './setup.js';
import { createApp } from '../src/app.js';
import { Restaurant, User, ClaimRequest } from '../src/models/index.js';
import { makePassword } from '../src/utils/passwords.js';

let admin, visitor;
const publicPath = '/api/claims';
const adminPath = '/api/admin/claims';
// Set up one administrator and an ordinary user for permission checks.
async function start() {
  await setup();
  admin = await customer('Reviewer');
  visitor = await customer('Visitor');
  await User.findByIdAndUpdate(admin.user.id, { role: 'admin' });
}
beforeAll(start, 65000);
afterAll(teardown, 20000);

// Create a fresh unclaimed restaurant and valid contact form.
async function form(id) {
  const restaurant = await Restaurant.create({
    name: 'Cafe [' + id + ']',
    osmType: 'node',
    osmId: id,
    location: { type: 'Point', coordinates: [0, 0] },
  });
  return {
    restaurantId: restaurant.id,
    ownerName: 'Test Owner',
    ownerEmail: 'owner' + id + '@example.org',
    phone: '0000000000',
  };
}
// Send one approval or rejection with the selected user identity.
function decide(id, action, account = admin) {
  return ctx.api
    .post(adminPath + '/' + id + '/' + action)
    .auth(account.token, { type: 'bearer' })
    .send({});
}
// Check literal search, duplicate email, competing claims, socket payload and shared IP limit.
async function submission() {
  const input = await form(1);
  const socket = io(ctx.url, {
    auth: { token: admin.token },
    transports: ['websocket'],
    reconnection: false,
  });
  try {
    await once(socket, 'connect');
    const listing = await ctx.api.get(publicPath + '/restaurants').query({ q: 'CAFE [1]' });
    expect(listing.body.data).toEqual([{ id: input.restaurantId, name: 'Cafe [1]' }]);
    const duplicate = await ctx.api
      .post(publicPath)
      .send({ ...input, ownerEmail: visitor.user.email });
    expect(duplicate.body.error.code).toBe('EMAIL_IN_USE');
    const event = once(socket, 'claim:new');
    const responses = await Promise.all([
      ctx.api.post(publicPath).send(input),
      ctx.api.post(publicPath).send(input),
    ]);
    const results = {};
    for (const response of responses) results[response.status] = response.body;
    expect(results[409].error.code).toBe('RESTAURANT_NOT_CLAIMABLE');
    expect(results[201].data.status).toBe('PENDING');
    expect(await event).toEqual([
      { claimId: results[201].data.claimId, restaurantName: 'Cafe [1]' },
    ]);
    expect(await ClaimRequest.countDocuments({ restaurant: input.restaurantId })).toBe(1);
    expect((await ctx.api.get(publicPath + '/restaurants')).body.data).toEqual([]);
    expectStatus(await ctx.api.post(publicPath).send(input), 429);
  } finally {
    socket.disconnect();
  }
}
// Use an isolated public limiter for each independent review scenario.
async function pending(id) {
  const input = await form(id);
  const response = await request(createApp(ctx.env)).post(publicPath).send(input);
  expectStatus(response, 201);
  return { ...input, id: response.body.data.claimId };
}
// Check the winning approval, staff login and forced password rotation.
async function approval() {
  const input = await pending(2);
  expectStatus(await decide(input.id, 'approve', visitor), 403);
  const logs = [];
  // Hold access lines in memory only for the privacy assertion.
  function capture(line) {
    logs.push(String(line));
    return true;
  }
  const spy = vi.spyOn(process.stdout, 'write').mockImplementation(capture);
  let data;
  try {
    const responses = await Promise.all([
      decide(input.id, 'approve'),
      decide(input.id, 'approve'),
    ]);
    const codes = [];
    for (const response of responses) {
      codes.push(response.status);
      if (response.status === 200) {
        expect(response.headers['cache-control']).toBe('no-store');
        data = response.body.data;
      } else expect('tempPassword' in response.body).toBe(false);
    }
    expect(codes.sort()).toEqual([200, 409]);
    expect(data.tempPassword.length).toBe(16);
    expect(data.claim.status).toBe('APPROVED');
    const saved = await Restaurant.findById(input.restaurantId);
    expect(saved.status).toBe('APPROVED');
    expect(String(saved.owner)).toBe(data.owner.id);
    const owner = await User.findById(data.owner.id).select('+passwordHash');
    expect(owner.passwordHash !== data.tempPassword).toBe(true);
    const login = await ctx.api
      .post('/api/auth/login')
      .send({ email: input.ownerEmail, password: data.tempPassword });
    expectStatus(login, 200);
    const { token, user } = login.body.data;
    expect(user.role).toBe('restaurant');
    expect(user.mustChangePassword).toBe(true);
    const denied = await ctx.api.get('/owner/' + saved.id).auth(token, { type: 'bearer' });
    expect(denied.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    expectStatus(
      await ctx.api
        .post('/api/auth/change-password')
        .auth(token, { type: 'bearer' })
        .send({ currentPassword: data.tempPassword, newPassword: makePassword() }),
      200,
    );
    expectStatus(await ctx.api.get('/owner/' + saved.id).auth(token, { type: 'bearer' }), 200);
    const list = await ctx.api
      .get(adminPath)
      .query({ status: 'APPROVED', limit: 1 })
      .auth(admin.token, { type: 'bearer' });
    expect(list.body.meta).toEqual({ page: 1, limit: 1, total: 1 });
    expect(JSON.stringify(list.body).includes(data.tempPassword)).toBe(false);
    expectStatus(await decide(input.id, 'approve'), 409);
  } finally {
    spy.mockRestore();
  }
  expect(logs.join('').includes(data.tempPassword)).toBe(false);
}
// A rejected claim must free its restaurant for another public claim.
async function rejection() {
  const input = await pending(3);
  const response = await decide(input.id, 'reject');
  expect(response.body.data.claim.status).toBe('REJECTED');
  expect((await Restaurant.findById(input.restaurantId)).status).toBe('UNCLAIMED');
  expectStatus(await decide(input.id, 'approve'), 409);
  expectStatus(await request(createApp(ctx.env)).post(publicPath).send(input), 201);
}
// Simulate a lost conditional update and check the new account is removed.
async function rollback() {
  const input = await pending(4);
  const update = vi.spyOn(Restaurant, 'updateOne').mockResolvedValueOnce({ matchedCount: 0 });
  try {
    expectStatus(await decide(input.id, 'approve'), 409);
  } finally {
    update.mockRestore();
  }
  expect(await User.exists({ email: input.ownerEmail })).toBeNull();
  expect((await Restaurant.findById(input.restaurantId)).status).toBe('PENDING_CLAIM');
  expect((await ClaimRequest.findById(input.id)).status).toBe('PENDING');
}
// A failed claim insert must not leave the restaurant reserved.
async function failedInsert() {
  const input = await form(5);
  const create = vi
    .spyOn(ClaimRequest, 'create')
    .mockRejectedValueOnce(new Error('Simulated insert failure'));
  try {
    expectStatus(await request(createApp(ctx.env)).post(publicPath).send(input), 500);
  } finally {
    create.mockRestore();
  }
  expect((await Restaurant.findById(input.restaurantId)).status).toBe('UNCLAIMED');
}
test('literal lookup, email check, double claim, event and rate limit', submission);
test('one approval wins, no password in logs and forced change works', approval);
test('rejection releases the restaurant', rejection);
test('approval rolls back the temporary owner', rollback);
test('failed claim insert releases its reservation', failedInsert);

// Check approval if a customer registers with the proposed owner email after submission.
async function emailRace() {
  const input = await pending(6);
  const created = await ctx.api
    .post('/api/auth/register')
    .send({ email: input.ownerEmail, name: 'Customer', password: makePassword() });
  expectStatus(created, 201);
  const result = await decide(input.id, 'approve');
  expectStatus(result, 409);
  expect(result.body.error.code).toBe('EMAIL_IN_USE');
  expect((await ClaimRequest.findById(input.id)).status).toBe('PENDING');
  expect((await User.findById(created.body.data.user.id)).role).toBe('user');
}
test('approval handles an email registered after submission', emailRace);

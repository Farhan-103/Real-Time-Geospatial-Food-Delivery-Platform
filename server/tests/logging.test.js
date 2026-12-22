// Check real access logs without echoing any request data on failure.
import { expect, test, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { makePassword } from '../src/utils/passwords.js';
// Capture only the status and route check from a rejected request.
async function logging() {
  const app = createApp({
    CLIENT_ORIGIN: 'http://localhost:5173',
    RATE_LIMIT_WINDOW_MINUTES: 15,
    RATE_LIMIT_MAX: 100,
  });
  const marker = makePassword();
  let matched = false;
  let privateValueSeen = false;
  // Suppress captured log output and remember only the check results.
  function capture(line) {
    matched ||= String(line).includes('POST /api/auth/login 400');
    privateValueSeen ||= String(line).includes(marker);
    return true;
  }
  const spy = vi.spyOn(process.stdout, 'write').mockImplementation(capture);
  try {
    await request(app)
      .post('/api/auth/login')
      .query({ note: marker })
      .auth(marker, { type: 'bearer' })
      .send({ password: marker });
  } finally {
    spy.mockRestore();
  }
  expect(matched).toBe(true);
  expect(privateValueSeen).toBe(false);
}
test('logs full failed route without query, authorization or body', logging);

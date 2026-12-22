// Check API envelopes, safe errors and redirects using isolated Axios adapters.
import { test, expect, vi } from 'vitest';
import { api, publicError } from '../src/api/client.js';
import { getToken, saveToken, home } from '../src/auth/session.js';

// Mimic a failed HTTP response while checking that the bearer header is present.
async function reject(config) {
  expect(config.headers.Authorization === 'Bearer ' + getToken()).toBe(true);
  const status = config.url === '/expired' ? 401 : 403;
  throw {
    config,
    response: {
      status,
      data: { error: { code: 'PASSWORD_CHANGE_REQUIRED', message: 'Change required' } },
    },
  };
}
// Verify both session signals and avoid passing request internals into the UI.
async function errors() {
  saveToken(crypto.randomUUID());
  const expired = vi.fn(),
    forced = vi.fn();
  window.addEventListener('session-expired', expired, { once: true });
  window.addEventListener('change-required', forced, { once: true });
  for (const path of ['/expired', '/blocked'])
    await expect(api.get(path, { adapter: reject })).rejects.toThrow('Change required');
  expect(expired).toHaveBeenCalledTimes(1);
  expect(forced).toHaveBeenCalledTimes(1);
  expect(publicError({}).message).toMatch(/Cannot reach/);
  expect(home({ role: 'unknown' })).toBe('/login');
}
// Preserve the pagination envelope but unwrap ordinary data responses.
async function envelopes() {
  // Supply a local response instead of making any HTTP requests.
  async function adapter(config) {
    return { data: { data: [1], meta: config.url === '/list' ? { total: 1 } : undefined } };
  }
  expect(await api.get('/list', { adapter })).toEqual({ data: [1], meta: { total: 1 } });
  expect(await api.get('/plain', { adapter })).toEqual([1]);
}
test('session signals and safe error mapping', errors);
test('response unwrapping and metadata', envelopes);

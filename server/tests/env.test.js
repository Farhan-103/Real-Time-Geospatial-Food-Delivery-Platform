// Check settings with a temporary file so tests never change server/.env.
import { test, expect } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ensureSecret, readSettings, validateEnv } from '../src/config/env.js';

// Check that a key survives a restart and defaults have the right types.
function checkDefaults() {
  const dir = mkdtempSync(join(tmpdir(), 'food-env-'));
  try {
    const path = join(dir, '.env');
    const settings = readSettings(path, {});
    ensureSecret(settings, path);
    const second = readSettings(path, {});
    ensureSecret(second, path);
    expect(second.JWT_SECRET === settings.JWT_SECRET && second.JWT_SECRET.length === 64).toBe(
      true,
    );
    const env = validateEnv({
      ...second,
      MONGO_URI: 'mongodb://localhost',
      NOMINATIM_USER_AGENT: 'Demo (test@example.org)',
    });
    expect(env.PORT).toBe(5000);
    expect(env.RATE_LIMIT_MAX).toBe(100);
  } finally {
    rmSync(dir, { recursive: true });
  }
}
test('generates once and loads defaults', checkDefaults);

// Missing production settings must be reported together.
function checkMissing() {
  const settings = { NODE_ENV: 'production', PORT: 'invalid' };
  ensureSecret(settings);
  expect(validateEnv.bind(null, settings)).toThrow(
    /PORT.*MONGO_URI.*JWT_SECRET.*NOMINATIM_USER_AGENT/,
  );
}
test('production fails without required values', checkMissing);

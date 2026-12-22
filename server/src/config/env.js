// Read server settings for the entry point and command-line scripts.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import Joi from 'joi';

const localFile = fileURLToPath(new URL('../../.env', import.meta.url));
const positive = Joi.number().positive();
const count = positive.integer();
const email = Joi.string()
  .lowercase()
  .email({ tlds: { allow: false } });
const url = Joi.string().uri({ scheme: ['http', 'https'] });
const schema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: count.max(65535).default(5000),
  CLIENT_ORIGIN: url.pattern(/^https?:\/\/[^/?#]+$/).default('http://localhost:5173'),
  MONGO_URI: Joi.string()
    .pattern(/^mongodb(?:\+srv)?:\/\/\S+/)
    .required(),
  MONGO_DB_NAME: Joi.string()
    .pattern(/^[\w-]+$/)
    .default('fooddelivery'),
  JWT_SECRET: Joi.string().trim().min(32).required(),
  JWT_EXPIRES_IN: Joi.string()
    .pattern(/^[1-9]\d*[smhdwy]$/)
    .default('1d'),
  BCRYPT_ROUNDS: count.min(4).max(31).default(10),
  SEED_ADMIN_EMAIL: email.default('admin@demo.local'),
  SEED_DELIVERY_EMAIL: email
    .invalid(Joi.ref('SEED_ADMIN_EMAIL'))
    .default('delivery@demo.local'),
  OVERPASS_URL: url.default('https://overpass-api.de/api/interpreter'),
  NOMINATIM_BASE_URL: url.default('https://nominatim.openstreetmap.org'),
  NOMINATIM_USER_AGENT: Joi.string()
    .pattern(/^[^\r\n]*[^\s(]+@[^\s)]+\.[^\s)]+[^\r\n]*$/)
    .required(),
  NOMINATIM_MIN_INTERVAL_MS: count.min(1000).default(1100),
  GEO_CACHE_TTL_DAYS: positive.default(30),
  MAP_SIDE_KM: positive.default(2),
  SEARCH_MAX_DISTANCE_M: positive.default(1500),
  ASSIGN_MAX_DISTANCE_M: positive.default(3000),
  OFFER_TIMEOUT_SECONDS: positive.default(60),
  ASSIGN_RETRY_DELAY_SECONDS: positive.default(20),
  MAX_ASSIGN_RETRIES: count.default(3),
  ORDER_ACCEPT_TIMEOUT_MINUTES: positive.default(5),
  SWEEP_INTERVAL_SECONDS: positive.default(30),
  AGENTS_PER_AREA: count.default(8),
  AGENTS_GLOBAL_CAP: count.default(200),
  RECO_MIN_VOTES: positive.default(20),
  RECO_GLOBAL_AVG: Joi.number().min(1).max(5).default(3.5),
  RATE_LIMIT_WINDOW_MINUTES: positive.default(15),
  RATE_LIMIT_MAX: count.default(100),
});

// Read local values and let explicit process settings take precedence.
export function readSettings(path = localFile, system = process.env) {
  const file = existsSync(path) ? dotenv.parse(readFileSync(path)) : {};
  return { ...file, ...system, JWT_SECRET: system.JWT_SECRET?.trim() || file.JWT_SECRET };
}

// Save a random development key once. Production must supply its own key.
export function ensureSecret(settings, path = localFile) {
  if (settings.JWT_SECRET?.trim() || settings.NODE_ENV === 'production') return;
  settings.JWT_SECRET = randomBytes(32).toString('hex');
  appendFileSync(path, '\nJWT_SECRET=' + settings.JWT_SECRET + '\n', { mode: 0o600 });
  console.info('Generated a local JWT secret.');
}

// Return typed settings and report only field names if validation fails.
export function validateEnv(settings) {
  const { value, error } = schema.validate(settings, {
    abortEarly: false,
    stripUnknown: true,
  });
  const fields = new Set();
  for (const issue of error?.details ?? []) fields.add(issue.path[0]);
  if (value.SEED_ADMIN_EMAIL === value.SEED_DELIVERY_EMAIL) fields.add('SEED_DELIVERY_EMAIL');
  if (fields.size) throw new Error('Missing or invalid settings: ' + [...fields].join(', '));
  return Object.freeze(value);
}

// Prepare the settings used by a real server or database script.
export function loadEnv() {
  const settings = readSettings();
  ensureSecret(settings);
  return validateEnv(settings);
}

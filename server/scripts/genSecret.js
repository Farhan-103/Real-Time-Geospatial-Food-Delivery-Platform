// Generate a local signing key without needing a configured database.
import { ensureSecret, readSettings } from '../src/config/env.js';
const settings = readSettings();
ensureSecret(settings);
if (!settings.JWT_SECRET?.trim()) throw new Error('JWT_SECRET is required in production');

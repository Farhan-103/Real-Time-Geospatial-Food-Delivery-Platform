// Prepare local demo accounts and save new passwords only in the ignored file.
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { User } from '../models/User.js';
import { hashPassword, makePassword } from '../utils/passwords.js';
const localPath = fileURLToPath(new URL('../../.seed-credentials.txt', import.meta.url));

// Create missing accounts or reset matching roles when explicitly requested.
export async function seedAccounts(env, reset = false, path = localPath) {
  const entries = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  let changed = 0;
  for (const [role, email, name] of [
    ['admin', env.SEED_ADMIN_EMAIL, 'Demo Admin'],
    ['delivery', env.SEED_DELIVERY_EMAIL, 'Delivery Console'],
  ]) {
    const existing = await User.findOne({ email });
    // Never promote an unrelated user with the configured email.
    if (existing && existing.role !== role) throw new Error('Seed account role mismatch');
    if (existing && !reset) continue;
    const password = makePassword();
    const passwordHash = await hashPassword(password, env);
    entries[role] = { email, password };
    // Stage the file before changing the database to catch write failures early.
    const temporary = path + '.tmp';
    writeFileSync(temporary, JSON.stringify(entries, null, 2), { mode: 0o600 });
    if (existing) await User.updateOne({ _id: existing.id, role }, { $set: { passwordHash } });
    else await User.create({ name, email, passwordHash, role });
    renameSync(temporary, path);
    changed++;
  }
  return changed;
}

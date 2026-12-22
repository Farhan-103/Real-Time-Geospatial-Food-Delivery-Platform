// Seed the two demo accounts using the local server settings.
import { runDatabase } from './runDatabase.js';
import { seedAccounts } from '../src/services/seedService.js';
// Report where the owner can read new credentials without logging them.
async function seed(env) {
  const count = await seedAccounts(env, process.argv.includes('--reset-passwords'));
  console.info(
    count
      ? 'New credentials saved in server/.seed-credentials.txt'
      : 'Seed accounts unchanged.',
  );
}
await runDatabase(seed);

// Build any missing indexes for the configured server database.
import { runDatabase } from './runDatabase.js';
import { syncIndexes } from '../src/config/db.js';
await runDatabase(syncIndexes);
if (!process.exitCode) console.info('Indexes ready.');

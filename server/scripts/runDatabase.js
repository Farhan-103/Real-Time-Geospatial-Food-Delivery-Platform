// Run a local database task with a guaranteed disconnect.
import mongoose from 'mongoose';
import { loadEnv } from '../src/config/env.js';
import { connectDb } from '../src/config/db.js';
// Supply validated settings to a script without logging database errors or credentials.
export async function runDatabase(task) {
  try {
    const env = loadEnv();
    await connectDb(env);
    await task(env);
  } catch (error) {
    console.error(
      error.message.startsWith('Missing or invalid settings:')
        ? error.message
        : 'Database task failed. Check MongoDB, local file access and account roles.',
    );
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

// Start the local food delivery API and close its resources on exit.
import mongoose from 'mongoose';
import { loadEnv } from './config/env.js';
import { start } from './start.js';
try {
  const env = loadEnv();
  const { io } = await start(env);
  console.info('Food Delivery listening on port', env.PORT);
  // Release sockets and database connections on a normal shutdown.
  async function shutdown() {
    await io.close();
    await mongoose.disconnect();
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (error) {
  console.error(
    error.message.startsWith('Missing or invalid settings:')
      ? error.message
      : 'Startup failed. Check local settings, MongoDB and the server port.',
  );
  await mongoose.disconnect();
  process.exitCode = 1;
}

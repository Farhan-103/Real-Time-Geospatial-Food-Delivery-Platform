// Share the real HTTP and socket startup sequence with integration tests.
import { recover } from './jobs/recovery.js';
import { clearTimers } from './jobs/timers.js';
import { startSweeper } from './jobs/sweeper.js';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { connectDb } from './config/db.js';
import { createApp } from './app.js';
import { attachSockets } from './sockets/index.js';
// Wait for MongoDB and return the listening server and socket manager.
export async function start(env, port = env.PORT, extraRoutes) {
  await connectDb(env);
  const http = createServer(createApp(env, extraRoutes));
  const io = attachSockets(http, env);
  http.once('close', clearTimers);
  await recover(env);
  http.listen(port, 'localhost');
  await once(http, 'listening');
  startSweeper(http, env);
  return { http, io };
}

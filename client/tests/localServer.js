// Run the actual Express and Socket.io server with a disposable database for client tests.
import { once } from 'node:events';
import { seed } from './fixtures.js';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
const serverRequire = createRequire(new URL('../../server/package.json', import.meta.url));
const mongoose = serverRequire('mongoose');
const { MongoMemoryServer } = serverRequire('mongodb-memory-server');
import { start } from '../../server/src/start.js';
import { validateEnv } from '../../server/src/config/env.js';
import { User, Restaurant, ClaimRequest } from '../../server/src/models/index.js';
import { makePassword, hashPassword } from '../../server/src/utils/passwords.js';
import { toPoint } from '../../server/src/utils/geo.js';

process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';
const db = await MongoMemoryServer.create({ instance: { launchTimeout: 45000 } });
const env = validateEnv({
  NODE_ENV: 'test',
  MONGO_URI: db.getUri(),
  MONGO_DB_NAME: 'client_test',
  JWT_SECRET: randomBytes(32).toString('hex'),
  NOMINATIM_USER_AGENT: 'Test (test@example.org)',
  BCRYPT_ROUNDS: 4,
});
const { http, io } = await start(env, 0);
const accounts = { kitchen: await seed(env) };
// Only the standalone browser test supplies an in-memory seed through IPC.
if (process.argv[2] === 'browser') process.send('ready');
const key = process.argv[2] === 'browser' ? (await once(process, 'message'))[0] : null;
for (const role of ['restaurant', 'admin', 'delivery', 'user']) {
  const password = key ? key + role + '1' : makePassword();
  const email = role + '@example.org';
  await User.create({
    name: 'Test ' + role,
    email,
    role,
    passwordHash: await hashPassword(password, env),
    mustChangePassword: role === 'restaurant',
  });
  accounts[role] = { email, password };
}
await Restaurant.create({
  name: 'Demo Bistro',
  osmId: 1,
  osmType: 'node',
  location: toPoint(0, 0),
});
// Return only a count or close test resources when the parent requests it.
async function command(message) {
  if (message === 'check')
    process.send(await ClaimRequest.countDocuments({ status: 'PENDING' }));
  if (message === 'reconnect')
    for (const socket of io.sockets.sockets.values()) socket.conn.close();
  if (message === 'close') {
    await io.close();
    await mongoose.disconnect();
    await db.stop();
    process.disconnect();
  }
}
process.on('message', command);
// Pass the generated test credentials privately to the test process without console output.
process.send({
  accounts: key ? undefined : accounts,
  url: 'http://localhost:' + http.address().port,
});

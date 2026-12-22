// Exercise the full role handoff using rendered screens and a separate disposable database.
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { roleJourney } from './roleJourney.jsx';
import { cleanup } from '@testing-library/react';
import { measure } from './customer.js';
import { test, vi } from 'vitest';
// Start and release the isolated HTTP server even if a browser assertion fails.
async function demo() {
  measure();
  const server = fork(resolve('tests/localServer.js'), [], {
    execArgv: [],
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });
  try {
    const [{ accounts, url }] = await once(server, 'message');
    await roleJourney(accounts, url);
  } finally {
    cleanup();
    if (server.connected) {
      const exit = once(server, 'exit');
      server.send('close');
      await exit;
    }
    vi.restoreAllMocks();
  }
}
test(
  'discovery, claim, one-time approval, publication, order, reassignment, delivery and review',
  demo,
  75000,
);

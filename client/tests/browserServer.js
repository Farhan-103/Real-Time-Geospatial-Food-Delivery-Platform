// Run the browser integration suite once against a fresh local database, outside the normal app.
import { createServer } from 'vite';
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';

let child,
  closing = false;
const preview = await createServer({
  server: { host: 'localhost', port: 5173, strictPort: true, hmr: false },
  plugins: [{ name: 'local-role-check', configureServer: setup }],
});
// Release Vite and MongoDB after a test, timeout or interruption.
async function close() {
  if (closing) return;
  closing = true;
  clearTimeout(deadline);
  if (child?.connected) {
    const done = once(child, 'exit');
    child.send('close');
    await done;
  }
  await preview.close();
}
// Limit the fixture to same-origin POST requests on this disposable Vite instance.
function setup(server) {
  // Create only a temporary server. Never serve account information to a browser.
  async function fixture(req, res, next) {
    if (!['/test-start', '/test-finish'].includes(req.url)) return next();
    if (
      req.method !== 'POST' ||
      req.headers.origin !== 'http://localhost:5173' ||
      req.headers.host !== 'localhost:5173'
    ) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (req.url === '/test-finish') {
      res.end();
      void close();
      return;
    }
    if (child) {
      res.writeHead(409);
      res.end();
      return;
    }
    let key = '';
    for await (const chunk of req) {
      key += chunk;
      if (key.length > 64) break;
    }
    if (!/^[a-f0-9]{32}$/.test(key)) {
      res.writeHead(400);
      res.end();
      return;
    }
    child = fork(resolve('tests/localServer.js'), ['browser'], {
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    await once(child, 'message');
    child.send(key);
    const [{ url }] = await once(child, 'message');
    res.end(url);
  }
  server.middlewares.use(fixture);
}
// Shut down an unused test instance automatically.
const deadline = setTimeout(close, 300000);
process.once('SIGINT', close);
await preview.listen();
console.info('Open http://localhost:5173/tests/browser.html for the local role check.');

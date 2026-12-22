// Exercise the rendered client against real local HTTP, sockets and temporary MongoDB.
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { beforeAll, afterAll, expect, test } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { App } from '../src/App.jsx';
import { settings } from '../src/config.js';
import { api } from '../src/api/client.js';
import { getToken } from '../src/auth/session.js';

let server, accounts;
// Use an ephemeral server port and keep all generated credentials in memory.
async function start() {
  server = fork(resolve('tests/localServer.js'), [], {
    execArgv: [],
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  });
  const [data] = await once(server, 'message');
  accounts = data.accounts;
  api.defaults.baseURL = data.url + '/api';
  settings.socket = data.url;
}
// Release the temporary server and its MongoDB process.
async function stop() {
  if (!server?.connected) return;
  const exit = once(server, 'exit');
  server.send('close');
  await exit;
}
beforeAll(start, 65000);
afterAll(stop, 20000);
// Mount a requested screen with simulated browser history.
function visit(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}
// Fill a named field without printing its contents in an assertion.
function fill(name, value) {
  fireEvent.change(document.getElementById(name), { target: { value } });
}
// Submit the first visible form using React's normal event path.
function submit() {
  fireEvent.submit(document.querySelector('form'));
}
// Wait for a heading without dumping password inputs on failure.
async function heading(title) {
  // Check for a successful navigation.
  function check() {
    expect(document.querySelector('h1')?.textContent).toBe(title);
  }
  await waitFor(check, { timeout: 4000 });
}
// Log in through the form using the disposable account for the specified role.
function login(role) {
  visit('/login');
  fill('email', accounts[role].email);
  fill('password', accounts[role].password);
  submit();
}
// Test every role's home screen, the mandatory owner gate and sign-out.
async function roles() {
  for (const [role, title] of Object.entries({
    user: 'Home',
    restaurant: 'Orders',
    delivery: 'Delivery console',
    admin: 'Administration',
  })) {
    login(role);
    if (role === 'restaurant') {
      await heading('Set your password');
      const value = randomBytes(14).toString('hex') + 'Z1';
      fill('currentPassword', accounts.restaurant.password);
      fill('newPassword', value);
      fill('confirm', value);
      submit();
    }
    await heading(title);
    await screen.findByText('Connected', {}, { timeout: 5000 });
    expect(Boolean(getToken())).toBe(true);
    if (role === 'restaurant') {
      await simulateFailure(403);
      await heading('Set your password');
      await simulateFailure(401);
    } else {
      fireEvent.click(screen.getByText('Sign out'));
    }
    await heading('Welcome back');
    expect(Boolean(getToken())).toBe(false);

    // Unmount before testing the next independent browser tab.
    cleanup();
  }
}
// Send a controlled API failure through the real interceptor and mounted router.
async function simulateFailure(status) {
  // Return only the fields that the client reads from a rejected request.
  async function adapter(config) {
    const code = status === 403 ? 'PASSWORD_CHANGE_REQUIRED' : 'UNAUTHENTICATED';
    throw { config, response: { status, data: { error: { code } } } };
  }
  // Wait for React to apply the session change before checking the page.
  async function request() {
    await expect(api.get('/auth/me', { adapter })).rejects.toMatchObject({ status });
  }
  await act(request);
}
// Restore the saved user, prevent cross-role access and reconnect after transport loss.
async function restore() {
  login('user');
  await heading('Home');
  cleanup();
  visit('/admin');
  await heading('Home');
  await screen.findByText('Connected');
  server.send('reconnect');
  await screen.findByText('Reconnecting', {}, { timeout: 4000 });
  await screen.findByText('Connected', {}, { timeout: 6000 });
}
// Register a new customer from the public page.
async function register() {
  visit('/register');
  fill('name', 'Test Customer');
  fill('email', 'new@example.org');
  fill('password', randomBytes(15).toString('hex') + 'Z1');
  submit();
  await heading('Home');
}
// Search an empty result first and then submit a real pending ownership request.
async function claim() {
  visit('/claim');
  fill('q', 'Missing');
  submit();
  await screen.findByText(/No unclaimed/);
  fill('q', 'Bistro');
  submit();
  fireEvent.click(await screen.findByText('Demo Bistro'));
  fill('ownerName', 'Test Owner');
  fill('ownerEmail', 'testowner@example.org');
  fill('phone', '0000000000');
  submit();
  await screen.findByText('Your claim is pending admin approval.');
  server.send('check');
  expect((await once(server, 'message'))[0]).toBe(1);
}
test('all role landings, forced change, connection and logout', roles, 30000);
test('session restoration, role guard and real socket reconnect', restore, 15000);
test('customer registration', register);
test('public restaurant search and claim against Express', claim);

import { journey } from './customer.js';
// Run the complete customer flow using only disposable accounts.
async function customer() {
  await journey(accounts, login);
}
test(
  'customer orders, tracks reassignment, receives delivery and rates once',
  customer,
  40000,
);

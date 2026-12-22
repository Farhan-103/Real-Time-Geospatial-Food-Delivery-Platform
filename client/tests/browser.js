// Exercise the same React integration suite in a real browser using only temporary fixtures.
import { cleanup } from '@testing-library/react';
import { roleJourney } from './roleJourney.jsx';
import { mapConfig } from '../src/map/mapConfig.js';
import '../src/styles/base.css';
import '../src/styles/customer.css';
import '../src/styles/operations.css';

// Show only stage names so credentials and location never appear in test diagnostics.
function report(stage) {
  document.getElementById('report').textContent = stage;
}
// Request a fresh local test database and test-only accounts in memory.
async function run() {
  let stage = 'initialization';
  const key = crypto.randomUUID().replaceAll('-', '');
  const response = await fetch('/test-start', { method: 'POST', body: key });
  if (!response.ok) {
    report('Start the isolated browser test server first.');
    return;
  }
  const url = await response.text();
  const accounts = {};
  for (const role of ['admin', 'delivery', 'user'])
    accounts[role] = { email: role + '@example.org', password: key + role + '1' };
  // Test the denial path without reading the browser's actual location or fetching tiles.
  Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true });
  mapConfig.tiles =
    'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="256" height="256"%3E%3C/svg%3E';
  // Track the current assertion group for a safe error message.
  function progress(name) {
    stage = name;
    report('Checking ' + name);
  }
  try {
    await roleJourney(accounts, url, progress);
    report('Passed all four roles from discovery through delivery and review.');
  } catch {
    report('Failed during ' + stage);
  } finally {
    cleanup();
    sessionStorage.removeItem('foodDelivery.token');
    await fetch('/test-finish', { method: 'POST' });
  }
}
void run();

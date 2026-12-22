// Drive the customer pages through a local order while test accounts perform role actions.
import { io } from 'socket.io-client';
import { settings } from '../src/config.js';
import { getToken } from '../src/auth/session.js';
import axios from 'axios';
import { expect, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { api } from '../src/api/client.js';

// Use an isolated HTTP client for each other role without changing the React session.
async function actor(fields) {
  const client = axios.create({ baseURL: api.defaults.baseURL });
  // Prevent Axios from including test account details in a failed run.
  function failure(error) {
    throw new Error('Local role request failed with status ' + error.response?.status);
  }
  client.interceptors.response.use(undefined, failure);
  const response = await client.post('/auth/login', fields);
  client.defaults.headers.common.Authorization = 'Bearer ' + response.data.data.token;
  return client;
}
// Wait for a visible action and click it.
async function click(label) {
  fireEvent.click(await screen.findByText(label, {}, { timeout: 4000 }));
}
// Count only map markers, excluding legend entries.
function count(kind) {
  return document.querySelectorAll('.badge-marker .' + kind).length;
}
// Watch live marker changes, without querying the server.
async function pins(kind, total) {
  // Verify the state of the rendered map.
  function check() {
    expect(count(kind)).toBe(total);
  }
  await waitFor(check, { timeout: 4000 });
}
// Supply a measured container and observer for Leaflet in the headless DOM.
export function measure() {
  // Give the simulated square a nonzero width and height.
  function size() {
    return 480;
  }
  for (const name of ['clientWidth', 'clientHeight'])
    vi.spyOn(Element.prototype, name, 'get').mockImplementation(size);
  // Simulate a browser that has a fixed viewport for this test.
  class Observer {
    // The initial layout is measured by the map on mount.
    observe() {}
    // No resize jobs survive this fixture.
    disconnect() {}
  }
  vi.stubGlobal('ResizeObserver', Observer);
}
// Observe the same refresh through a second map connection.
async function otherMap() {
  const observer = io(settings.socket, { auth: { token: getToken() } });
  try {
    const joined = await observer.timeout(4000).emitWithAck('map:join', {});
    expect(joined.ok).toBe(true);
    // Return the count of free agents without logging positions.
    function listen(resolve) {
      // Check that all moved pins are free.
      function refreshed({ agents }) {
        let free = 0;
        for (const agent of agents) if (agent.status === 'FREE') free++;
        resolve(free);
      }
      observer.once('agents:refreshed', refreshed);
    }
    const seen = new Promise(listen);
    await click('Refresh agents');
    await screen.findByText('Free agents refreshed');
    expect(await seen).toBe(8);
  } finally {
    observer.disconnect();
  }
}
// Follow the denied-location fallback, cart, live assignment and a single rating.
export async function journey(accounts, login) {
  measure();
  const owner = await actor(accounts.kitchen);
  const delivery = await actor(accounts.delivery);
  login('user');
  await screen.findByText('Use demo location');
  fireEvent.change(screen.getByLabelText('Search a place'), { target: { value: 'Sample' } });
  await click('Search places');
  await click('Sample district');
  await pins('user', 1);
  await pins('restaurant', 1);
  await pins('free', 8);
  await owner.patch('/owner/restaurant/open', { isOpen: false });
  await pins('restaurant', 0);
  await owner.patch('/owner/restaurant/open', { isOpen: true });
  await pins('restaurant', 1);
  await otherMap();
  await click('Browse all →');
  await screen.findByText('Sample Kitchen');
  fireEvent.click(screen.getByLabelText('Indian'));
  fireEvent.change(screen.getByLabelText('Max minutes'), { target: { value: '10' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));
  await screen.findByText(/No nearby restaurants match/);
  await click('Reset filters');
  await click('Sample Kitchen');
  await click('Add to cart');
  await click('View cart →');
  fireEvent.click(await screen.findByLabelText('Increase Rice bowl'));
  await click('Place order');
  await screen.findByText('Waiting for the restaurant');
  await pins('restaurant', 1);
  const [order] = (await api.get('/orders/my')).data;
  expect(order.totalAmount).toBe(240);
  const kitchen = '/owner/orders/' + order.id;
  const offer = '/delivery/offers/' + order.id;
  await owner.post(kitchen + '/accept', {});
  await pins('offered', 1);
  expect(
    document.querySelectorAll('.leaflet-overlay-pane path[stroke-dasharray]').length,
  ).toBe(2);
  const first = document.querySelector('.badge-marker .offered').parentElement.title;
  await delivery.post(offer + '/decline', {});
  // Confirm the replacement offer is shown on another agent.
  function changed() {
    const next = document.querySelector('.badge-marker .offered')?.parentElement.title;
    expect(Boolean(next && next !== first)).toBe(true);
  }
  await waitFor(changed);
  await delivery.post(offer + '/accept', {});
  await pins('busy', 1);
  expect(
    document.querySelectorAll('.leaflet-overlay-pane path:not([stroke-dasharray])').length,
  ).toBe(1);
  await screen.findByText(/Partner D\d+ assigned/);
  await owner.post(kitchen + '/preparing', {});
  await owner.post(kitchen + '/ready', {});
  await delivery.post('/delivery/orders/' + order.id + '/pickup', {});
  await screen.findByText('PICKED UP');
  await delivery.post('/delivery/orders/' + order.id + '/deliver', {});
  await pins('busy', 0);
  await click('View ratings and reviews →');
  fireEvent.click(await screen.findByLabelText('5 stars'));
  await click('Submit rating');
  await screen.findByText('Your rating · ★★★★★');
  expect(screen.queryByText('Submit rating')).toBeNull();
  expect((await api.get('/restaurants/' + order.restaurant.id)).rating).toBe(5);
  await expect(
    api.post('/orders/' + order.id + '/review', { rating: 4 }),
  ).rejects.toMatchObject({ code: 'ALREADY_REVIEWED' });
  await click('Home');
  await pins('free', 8);
  await screen.findByText(/Delivered — D\d+ is free/);
  await click('Sample Kitchen');
  await click('Add to cart');
  await click('View cart →');
  await click('Place order');
  await click('Cancel order');
  await screen.findByText('Order cancelled');
  expect(screen.queryByText('Cancel order')).toBeNull();
}

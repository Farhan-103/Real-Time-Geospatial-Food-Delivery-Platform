// Shared screen tests for a disposable browser or jsdom session.
import { render, cleanup, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { App } from '../src/App.jsx';
import { api } from '../src/api/client.js';
import { settings } from '../src/config.js';

// Change a form field with a visible label.
async function field(label, value) {
  fireEvent.change(await screen.findByLabelText(label), { target: { value } });
}
// Click a visible form action or navigation link.
async function click(text) {
  // A socket event can update the label before the preceding HTTP action returns.
  function enabled() {
    const control = screen.getByText(text);
    checkValue(Boolean(control.disabled), false);
    return control;
  }
  fireEvent.click(await waitFor(enabled, { timeout: 4000 }));
}
// Mount a fresh session to simulate a separate role tab.
function visit(path) {
  cleanup();
  sessionStorage.removeItem('foodDelivery.token');
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}
// Fill a password form without sending field values to test diagnostics.
function fill(id, value) {
  fireEvent.change(document.getElementById(id), { target: { value } });
}
// Submit the current login form and await a safe heading.
async function login({ email, password }, title) {
  visit('/login');
  fill('email', email);
  fill('password', password);
  fireEvent.submit(document.querySelector('form'));
  await heading(title);
}
// Check navigation without serializing the private password dialog.
async function heading(title) {
  // Keep failures limited to the title.
  function check() {
    checkValue(document.querySelector('h1')?.textContent, title);
  }
  await waitFor(check, { timeout: 4000 });
}
// A customer's selected place discovers the fixture before the owner claims it.
async function discoverAndClaim({ user }) {
  await login(user, 'Home');
  await field('Search a place', 'Sample');
  await click('Search places');
  await click('Sample district');
  // Search and reverse lookup share a geocoder queue with a one-second minimum gap.
  await screen.findByText(/Area checked/, {}, { timeout: 6000 });
  visit('/claim');
  fill('q', 'Sunrise');
  fireEvent.submit(document.querySelector('form'));
  await click('Sunrise Cafe');
  fill('ownerName', 'Test Owner');
  fill('ownerEmail', 'sunrise@example.org');
  fill('phone', '0000000000');
  fireEvent.submit(document.querySelector('form'));
  await screen.findByText('Your claim is pending admin approval.');
}
// Show the password exactly once and pass it privately to the next login.
async function approve(admin) {
  // Model the native dialog in jsdom.
  function open() {
    this.setAttribute('open', '');
  }
  if (!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal = open;
  await login(admin, 'Administration');
  checkValue(Boolean(screen.queryByText('Import area')), false);
  await click('Map');
  await screen.findByText(/3 restaurants/);
  await click('Claims');
  await click('Approve');
  // Check presence without including the secret in the assertion.
  function displayed() {
    checkValue(Boolean(document.querySelector('dialog[open] output')), true);
  }
  await waitFor(displayed, { timeout: 4000 });
  const password = document.querySelector('dialog output').textContent;
  const persisted = JSON.stringify(sessionStorage).includes(password);
  fireEvent.click(document.querySelector('dialog button:last-child'));
  checkValue(persisted, false);
  checkValue(Boolean(document.querySelector('dialog')), false);
  await screen.findByText('No pending claims.');
  await click('Restaurants');
  await click('Claims');
  await screen.findByText('No pending claims.');
  checkValue(Boolean(document.querySelector('dialog')), false);
  return { email: 'sunrise@example.org', password };
}
// Replace the initial password, save the restaurant profile and add a dish.
async function activate(owner) {
  await login(owner, 'Set your password');
  const next = crypto.randomUUID() + 'Z1';
  fill('currentPassword', owner.password);
  fill('newPassword', next);
  fill('confirm', next);
  fireEvent.submit(document.querySelector('form'));
  await heading('Orders');
  owner.password = next;
  await click('Profile');
  await field(/Cuisines/, 'indian, cafe');
  await field('Price for two', '200');
  await field('Delivery time (minutes)', '20');
  await click('Save profile');
  await screen.findByText('Profile saved');
  await click('Menu');
  await field('Dish name', 'Breakfast bowl');
  await field('Price', '100');
  await click('Add dish');
  await screen.findByText('Breakfast bowl');
  await click('Profile');
  await click('Go Live');
  await screen.findByText('ACTIVE');
}
// Use the customer dashboard and checkout after publication.
async function checkout(user) {
  await login(user, 'Home');
  await click('Use demo location');
  // Confirm that the published restaurant has a customer map marker.
  function visible() {
    checkValue(
      Boolean(document.querySelector('.badge-marker[title="Sunrise Cafe"] .restaurant')),
      true,
    );
  }
  await waitFor(visible, { timeout: 4000 });
  await click('Sunrise Cafe');
  await click('Add to cart');
  await click('View cart →');
  await click('Place order');
  await screen.findByText('Waiting for the restaurant');
}
// Decline the first offer and accept the next one through the actual console.
async function assign(owner, delivery) {
  await login(owner, 'Orders');
  await click('Accept');
  await screen.findByText('Preparing');
  await login(delivery, 'Delivery console');
  const first = (await screen.findByText(/Acting as/)).textContent;
  await click('Decline');
  // Do not let a stale card accept a newer offer.
  function replaced() {
    const current = screen.queryByText(/Acting as/)?.textContent;
    checkValue(Boolean(current && current !== first), true);
  }
  await waitFor(replaced, { timeout: 4000 });
  checkValue(Boolean(screen.queryByText('Test square')), false);
  await click('Accept');
  await screen.findByText('Waiting for the restaurant');
  await screen.findByText('Test square');
}
// Finish the kitchen, pickup and delivery, then verify both views of the review.
async function finish(owner, { delivery, user }) {
  await login(owner, 'Orders');
  await click('Preparing');
  await click('Ready');
  await screen.findByText('READY', { selector: 'span' });
  await login(delivery, 'Delivery console');
  await click('Picked up');
  await click('Delivered');
  await screen.findByText('No active deliveries.');
  await login(user, 'Home');
  await click('My orders');
  fireEvent.click(await screen.findByLabelText('5 stars'));
  await click('Submit rating');
  await screen.findByText('Your rating · ★★★★★');
  await login(owner, 'Orders');
  await click('Reviews');
  await screen.findByText(/5.00 · 1 review/);
}
// Run the complete test sequence in either a browser or jsdom.
export async function roleJourney(accounts, url, progress) {
  api.defaults.baseURL = url + '/api';
  settings.socket = url;
  progress?.('discovery and claim');
  await discoverAndClaim(accounts);
  progress?.('one-time approval');
  const owner = await approve(accounts.admin);
  progress?.('owner activation');
  await activate(owner);
  progress?.('customer checkout');
  await checkout(accounts.user);
  progress?.('offer and reassignment');
  await assign(owner, accounts.delivery);
  progress?.('delivery and rating');
  await finish(owner, accounts);
}
// Keep failures free of form values, DOM dumps and sensitive response fields.
function checkValue(actual, expected) {
  if (actual !== expected) throw new Error('Unexpected role screen');
}

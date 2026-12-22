// Shared isolated accounts, menus and saved addresses for order and review tests.
import { setup, ctx, customer, expectStatus } from './setup.js';
import { Restaurant, User, MenuItem, Order } from '../src/models/index.js';
import { toPoint } from '../src/utils/geo.js';
export const fx = {};
const deliveryLocation = toPoint(0, 0);
// Create a login with a trusted role and a test address without calling external services.
export async function actor(name, role = 'user') {
  const account = await customer(name);
  await User.findByIdAndUpdate(account.user.id, {
    name: name + ' Last',
    role,
    deliveryAddress: { location: deliveryLocation, text: 'Test Street', note: 'Side gate' },
  });
  return account;
}
// Give each test file one fresh database and separate identities for access checks.
export async function prepare() {
  await setup();
  fx.buyer = await actor('Buyer');
  fx.other = await actor('Another');
  fx.owner = await actor('Owner', 'restaurant');
  fx.rival = await actor('Rival', 'restaurant');
  fx.admin = await actor('Manager', 'admin');
  fx.delivery = await actor('Rider', 'delivery');
  for (const [i, key] of ['owner', 'rival'].entries()) {
    const shop = await Restaurant.create({
      name: 'Kitchen ' + i,
      osmType: 'way',
      osmId: i + 1,
      owner: fx[key].user.id,
      status: 'ACTIVE',
      isOpen: true,
      location: toPoint(0, 0.001),
    });
    fx[key].shop = shop;
    fx[key].item = await MenuItem.create({ restaurant: shop.id, name: 'Rice', price: 10.15 });
  }
  fx.shop = fx.owner.shop;
  fx.item = fx.owner.item;
}
// Send a local authenticated request without logging its body.
export function request(account, method, path, body) {
  return ctx.api[method](path).auth(account.token, { type: 'bearer' }).send(body);
}
// Check only status and return the safe result for specific field assertions.
export async function call(account, method, path, body, status = 200) {
  const response = await request(account, method, path, body);
  expectStatus(response, status);
  return response.body;
}
// Build a customer cart with a known price and quantity.
export function cart() {
  return { restaurantId: fx.shop.id, items: [{ menuItemId: fx.item.id, qty: 2 }] };
}
// Create an order in a specified state without relying on future delivery actions.
export function fixtureOrder(status = 'PLACED', extra = {}) {
  return Order.create({
    restaurant: fx.shop.id,
    customer: fx.buyer.user.id,
    deliveryLocation,
    addressText: 'Test Street',
    addressNote: 'Side gate',
    status,
    ...extra,
  });
}

// Supply a local restaurant and stub geocoding for real Express integration tests.
import { User, Restaurant, MenuItem } from '../../server/src/models/index.js';
import { hashPassword, makePassword } from '../../server/src/utils/passwords.js';
import { toPoint } from '../../server/src/utils/geo.js';

// Intercept geocoder HTTP in this disposable server process only.
async function geocode(url) {
  if (new URL(url).pathname.endsWith('/interpreter'))
    return Response.json({
      elements: [
        {
          id: 99,
          type: 'node',
          lat: 0,
          lon: 0,
          tags: { name: 'Sunrise Cafe', amenity: 'cafe', cuisine: 'cafe' },
        },
      ],
    });
  if (url.pathname.endsWith('/search'))
    return Response.json([{ lat: 0, lon: 0, display_name: 'Sample district' }]);
  if (url.pathname.endsWith('/reverse')) return Response.json({ display_name: 'Test square' });
  throw new Error('Unexpected external request');
}
// Seed a separate, activated owner and a single available menu item.
export async function seed(env) {
  globalThis.fetch = geocode;

  const password = makePassword(),
    email = 'kitchen@example.org';
  const owner = await User.create({
    email,
    name: 'Kitchen owner',
    passwordHash: await hashPassword(password, env),
    role: 'restaurant',
  });
  const shop = await Restaurant.create({
    name: 'Sample Kitchen',
    osmType: 'node',
    osmId: 2,
    location: toPoint(0.001, 0.001),
    status: 'ACTIVE',
    isOpen: true,
    cuisines: ['indian'],
    avgDeliveryTime: 20,
    priceForTwo: 240,
    owner: owner.id,
  });
  await MenuItem.create({
    restaurant: shop.id,
    name: 'Rice bowl',
    price: 120,
    category: 'Lunch',
  });
  return { password, email };
}

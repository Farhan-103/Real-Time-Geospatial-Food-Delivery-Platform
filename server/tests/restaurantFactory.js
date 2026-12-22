// Generate repeatable restaurant data for search tests and the isolated explain script.
import { Restaurant } from '../src/models/Restaurant.js';
import { boxFromCenter, toPoint } from '../src/utils/geo.js';

// Build an active restaurant with rating totals matching its supplied average.
export function restaurantRow(id, point, fields = {}) {
  const { rating = 0, ratingCount = 0 } = fields;
  return {
    osmType: 'node',
    osmId: id,
    name: 'Demo ' + id,
    status: 'ACTIVE',
    isOpen: true,
    location: toPoint(point.lat, point.lng),
    cuisines: ['indian'],
    ratingSum: rating * ratingCount,
    ...fields,
  };
}

// Fill a grid twice the map width to exercise both index and square filtering.
export async function seedGrid(center, sideKm, width = 40) {
  const { south, west, north, east } = boxFromCenter(center.lat, center.lng, sideKm * 2);
  const rows = [];
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const id = y * width + x + 1;
      // Offset by half a cell so points do not lie on the square edges.
      const point = {
        lat: south + ((north - south) * (y + 0.5)) / width,
        lng: west + ((east - west) * (x + 0.5)) / width,
      };
      const ratingCount = id % 11 === 0 ? 0 : 10 * ((id % 50) + 1);
      rows.push(
        restaurantRow(id, point, {
          isOpen: id % 13 !== 0,
          status: id % 17 === 0 ? 'SUSPENDED' : 'ACTIVE',
          cuisines: [['italian', 'indian', 'pizza'][id % 3]],
          priceForTwo: 100 + (id % 600),
          avgDeliveryTime: 10 + (id % 45),
          ratingCount,
          rating: ratingCount ? 3 + (id % 21) / 10 : 0,
        }),
      );
    }
  }
  await Restaurant.insertMany(rows);
  return rows.length;
}

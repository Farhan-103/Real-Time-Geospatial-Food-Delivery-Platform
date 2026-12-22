// Keep menu writes scoped to the authenticated owner's restaurant.
import { randomInt } from 'node:crypto';
import { MenuItem } from '../models/MenuItem.js';
import { menuTemplates } from '../data/menuTemplates.js';
import { HttpError, forbidden } from '../utils/httpError.js';

// Return only the documented menu fields, without database metadata.
function view({ id, name, description = '', price, category = '', isVeg, isAvailable }) {
  return { id, name, description, price, category, isVeg, isAvailable };
}
// List the full owner menu or just available items for a customer.
export async function listMenu(restaurant, availableOnly = false) {
  const filter = { restaurant };
  if (availableOnly) filter.isAvailable = true;
  const rows = await MenuItem.find(filter).sort({ category: 1, name: 1, _id: 1 });
  return rows.map(view);
}
// Assign the restaurant from the trusted owner record.
export async function addItem(restaurant, input) {
  return view(await MenuItem.create({ ...input, restaurant }));
}
// Distinguish missing items from an attempt to change a different owner's item.
async function missing(itemId) {
  if (await MenuItem.exists({ _id: itemId })) throw forbidden();
  throw new HttpError(404, 'NOT_FOUND', 'Menu item not found');
}
// Match the owner restaurant and item id in the same update.
export async function editItem(restaurant, itemId, input) {
  const row = await MenuItem.findOneAndUpdate(
    { _id: itemId, restaurant },
    { $set: input },
    { new: true, runValidators: true },
  );
  if (!row) return missing(itemId);
  return view(row);
}
// Delete only an item belonging to this restaurant.
export async function removeItem(restaurant, itemId) {
  const result = await MenuItem.deleteOne({ _id: itemId, restaurant });
  if (!result.deletedCount) await missing(itemId);
}
// Pick the first supported owner cuisine and generate prices inside each range.
export async function sampleMenu(shop, template) {
  let category = template;
  if (!category) {
    for (const cuisine of shop.cuisines) {
      const key = cuisine.replaceAll('_', ' ');
      if (Object.hasOwn(menuTemplates, key)) {
        category = key;
        break;
      }
    }
  }
  category ??= 'indian';
  const rows = [];
  for (const [name, min, max, isVeg] of menuTemplates[category]) {
    rows.push({
      restaurant: shop.id,
      name,
      category,
      price: randomInt(min, max + 1),
      isVeg,
      isAvailable: true,
    });
  }
  return (await MenuItem.insertMany(rows)).map(view);
}

// Read and replace the authenticated customer's single delivery address.
import { User } from '../models/User.js';
import { boxFromCenter, fromPoint, toPoint } from '../utils/geo.js';
import { HttpError, unauthenticated } from '../utils/httpError.js';

// Convert a stored address to the contract's public shape.
function view(address) {
  if (!address) return null;
  const { location, text, note, updatedAt } = address;
  return { address: { location: fromPoint(location), text, note, updatedAt } };
}
// Return only the address loaded by authentication for this user.
export function getAddress(req, res) {
  res.json({ data: view(req.user.deliveryAddress) });
}
// Replace the entire subdocument in one write so old notes and locations disappear.
export async function saveAddress(req, res) {
  const { lat, lng, note } = req.input;
  try {
    boxFromCenter(lat, lng, req.app.locals.env.MAP_SIDE_KM);
  } catch {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Unsupported map center', ['lat', 'lng']);
  }
  const text = await req.app.locals.nominatim.reverse(lat, lng);
  const deliveryAddress = { location: toPoint(lat, lng), text, note, updatedAt: new Date() };
  const user = await User.findOneAndUpdate(
    { _id: req.user.id, role: 'user', isActive: true },
    { $set: { deliveryAddress } },
    { new: true, runValidators: true },
  );
  if (!user) throw unauthenticated();
  res.json({ data: view(user.deliveryAddress) });
}
// Remove the saved address even if it was already empty.
export async function deleteAddress(req, res) {
  await User.updateOne(
    { _id: req.user.id, role: 'user', isActive: true },
    { $unset: { deliveryAddress: 1 } },
  );
  res.sendStatus(204);
}

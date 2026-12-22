// Shared field definitions keep references and locations consistent across models.
import { Schema } from 'mongoose';
export const roles = ['user', 'restaurant', 'delivery', 'admin'];
export const statuses = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'PICKED_UP',
  'DELIVERED',
  'REJECTED',
  'CANCELLED',
];
export const requiredText = { type: String, trim: true, required: true };
export const amount = { type: Number, min: 0, default: 0, validate: Number.isFinite };

// Build an ObjectId field for a related document.
export function ref(name, required = false) {
  return { type: Schema.Types.ObjectId, ref: name, required, default: null };
}

// Check both coordinates in MongoDB longitude-first order.
function validPair(pair) {
  return (
    pair.length === 2 &&
    pair.every(Number.isFinite) &&
    Math.abs(pair[0]) <= 180 &&
    Math.abs(pair[1]) <= 90
  );
}
// Store a GeoJSON point without an extra subdocument id.
export const point = new Schema(
  {
    type: { type: String, enum: ['Point'], required: true },
    coordinates: { type: [Number], required: true, validate: validPair },
  },
  { _id: false },
);
export const location = { type: point, required: true };

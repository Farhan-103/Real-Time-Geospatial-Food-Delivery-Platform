// Store menu entries belonging to a restaurant.
import { model, Schema } from 'mongoose';
import { ref, requiredText } from './fields.js';
const schema = new Schema(
  {
    restaurant: ref('Restaurant', true),
    name: requiredText,
    description: String,
    price: { type: Number, required: true, min: 0, validate: Number.isFinite },
    category: String,
    isVeg: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true },
);
schema.index({ restaurant: 1, isAvailable: 1 });
// Export the MenuItem model for database queries.
export const MenuItem = model('MenuItem', schema);

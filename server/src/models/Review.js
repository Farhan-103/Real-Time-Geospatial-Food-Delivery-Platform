// Store customer ratings and optional demo ratings.
import { model, Schema } from 'mongoose';
import { ref } from './fields.js';
const schema = new Schema(
  {
    user: ref('User'),
    restaurant: ref('Restaurant', true),
    order: ref('Order'),
    rating: { type: Number, min: 1, max: 5, required: true, validate: Number.isInteger },
    comment: { type: String, maxlength: 500 },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true },
);
// Demo ratings have no order and do not use a unique slot.
schema.index(
  { order: 1 },
  { unique: true, partialFilterExpression: { order: { $type: 'objectId' } } },
);
schema.index({ restaurant: 1, createdAt: -1 });
// Export the Review model for database queries.
export const Review = model('Review', schema);

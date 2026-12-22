// Store imported restaurants and their owner profiles.
import { model, Schema } from 'mongoose';
import { amount, location, ref, requiredText } from './fields.js';
const schema = new Schema(
  {
    name: requiredText,
    osmType: { type: String, enum: ['node', 'way'], required: true },
    osmId: { type: Number, required: true },
    location,
    osmCuisine: { type: String, default: '' },
    owner: ref('User'),
    status: {
      type: String,
      enum: ['UNCLAIMED', 'PENDING_CLAIM', 'APPROVED', 'ACTIVE', 'SUSPENDED'],
      default: 'UNCLAIMED',
    },
    description: { type: String, maxlength: 500 },
    cuisines: [{ type: String, trim: true, lowercase: true }],
    priceForTwo: amount,
    avgDeliveryTime: amount,
    isOpen: { type: Boolean, default: false },
    // Keep the owner's switch across suspension and track genuine activations separately from edits.
    wasOpen: { type: Boolean, default: false },
    activatedAt: Date,
    ratingSum: amount,
    ratingCount: amount,
    rating: { ...amount, max: 5 },
    importId: ref('AreaImport'),
  },
  { timestamps: true },
);
schema.index({ osmType: 1, osmId: 1 }, { unique: true });
// Filter visibility before measuring distance or sorting by rating.
schema.index({ status: 1, isOpen: 1, location: '2dsphere' });
for (const field of ['cuisines', 'priceForTwo', 'avgDeliveryTime'])
  schema.index({ status: 1, isOpen: 1, [field]: 1, rating: -1 });
schema.index({ name: 'text', cuisines: 'text' });
// Many unclaimed restaurants can have a null owner.
schema.index(
  { owner: 1 },
  { unique: true, partialFilterExpression: { owner: { $type: 'objectId' } } },
);
// Export the Restaurant model for database queries.
export const Restaurant = model('Restaurant', schema);

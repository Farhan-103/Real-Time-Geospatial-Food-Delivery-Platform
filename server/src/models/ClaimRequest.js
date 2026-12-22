// Store restaurant ownership applications and review decisions.
import { model, Schema } from 'mongoose';
import { ref, requiredText } from './fields.js';
const schema = new Schema(
  {
    restaurant: ref('Restaurant', true),
    ownerName: requiredText,
    ownerEmail: { ...requiredText, lowercase: true },
    phone: requiredText,
    note: { type: String, maxlength: 300 },
    status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
    reviewedBy: ref('User'),
    reviewedAt: Date,
    createdUser: ref('User'),
  },
  { timestamps: true },
);
schema.index({ restaurant: 1, status: 1 });
// Only pending requests compete for this unique slot.
schema.index(
  { restaurant: 1 },
  { unique: true, partialFilterExpression: { status: 'PENDING' } },
);
// Export the ClaimRequest model for database queries.
export const ClaimRequest = model('ClaimRequest', schema);

// Store demo agents separately from the shared login.
import { model, Schema } from 'mongoose';
import { location, ref, requiredText } from './fields.js';
const schema = new Schema(
  {
    code: { ...requiredText, unique: true, match: /^D[1-9]\d*$/ },
    location,
    status: { type: String, enum: ['FREE', 'OFFERED', 'BUSY'], default: 'FREE' },
    currentOrder: ref('Order'),
    isDemo: { type: Boolean, default: true },
  },
  { timestamps: true },
);
// Assignment searches for the nearest free agent.
schema.index({ status: 1, location: '2dsphere' });
// Export the DeliveryAgent model for database queries.
export const DeliveryAgent = model('DeliveryAgent', schema);

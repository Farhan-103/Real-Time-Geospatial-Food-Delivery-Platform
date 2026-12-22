// Store assignment history used by the map.
import { model, Schema } from 'mongoose';
import { location, ref, requiredText } from './fields.js';
const schema = new Schema(
  {
    order: ref('Order', true),
    orderShortId: { ...requiredText, uppercase: true, match: /^[A-F0-9]{6}$/ },
    agent: ref('DeliveryAgent'),
    agentCode: String,
    restaurantName: requiredText,
    restaurantLocation: location,
    type: {
      ...requiredText,
      enum: [
        'OFFERED',
        'DECLINED',
        'TIMEOUT',
        'ACCEPTED',
        'NO_AGENT',
        'CANCELLED',
        'DELIVERED',
      ],
    },
    distanceMeters: { type: Number, min: 0 },
    at: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
schema.index({ at: -1 });
schema.index({ order: 1, at: 1 });
schema.index({ restaurantLocation: '2dsphere' });
// Export the AssignmentEvent model for database queries.
export const AssignmentEvent = model('AssignmentEvent', schema);

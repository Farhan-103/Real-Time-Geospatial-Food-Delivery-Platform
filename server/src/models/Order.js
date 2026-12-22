// Store customer purchases and assignment state for room authorization.
import { model, Schema } from 'mongoose';
import { amount, location, ref, requiredText, roles, statuses } from './fields.js';
const schema = new Schema(
  {
    customer: ref('User', true),
    restaurant: ref('Restaurant', true),
    items: [
      {
        _id: false,
        menuItem: ref('MenuItem', true),
        name: requiredText,
        price: amount,
        qty: { type: Number, min: 1, max: 20, required: true, validate: Number.isInteger },
      },
    ],
    totalAmount: amount,
    addressText: String,
    addressNote: String,
    deliveryLocation: location,
    status: { type: String, enum: statuses, default: 'PLACED' },
    statusHistory: [
      {
        _id: false,
        status: { type: String, enum: statuses },
        at: Date,
        by: { type: String, enum: [...roles, 'system'] },
      },
    ],
    cancelReason: String,
    reviewed: { type: Boolean, default: false },
    assignment: {
      state: {
        type: String,
        enum: ['IDLE', 'SEARCHING', 'OFFERED', 'ASSIGNED', 'NO_AGENT'],
        default: 'IDLE',
      },
      pendingAgent: ref('DeliveryAgent'),
      assignedAgent: ref('DeliveryAgent'),
      offerExpiresAt: Date,
      declinedAgents: [ref('DeliveryAgent')],
      round: amount,
      nextRetryAt: Date,
    },
  },
  { timestamps: true },
);
schema.index({ customer: 1, createdAt: -1 });
schema.index({ restaurant: 1, status: 1, createdAt: -1 });
// The sweeper looks for stale orders and overdue offers.
schema.index({ status: 1, createdAt: 1 });
schema.index({ 'assignment.state': 1, 'assignment.offerExpiresAt': 1 });
// Export the Order model for database queries.
export const Order = model('Order', schema);

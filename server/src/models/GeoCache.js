// Store cached location results with automatic expiry.
import { model, Schema } from 'mongoose';
import { requiredText } from './fields.js';
const schema = new Schema(
  {
    key: { ...requiredText, unique: true },
    value: { type: Schema.Types.Mixed, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: true },
);

// Export the GeoCache model for database queries.
export const GeoCache = model('GeoCache', schema);

// Store import bounds, counts and hidden raw data.
import { model, Schema } from 'mongoose';
import { amount, location, ref, requiredText } from './fields.js';
const schema = new Schema(
  {
    center: location,
    sideKm: { type: Number, required: true, min: 0 },
    bbox: {
      south: { type: Number, min: -90, max: 90 },
      north: { type: Number, min: -90, max: 90 },
      east: { type: Number, min: -180, max: 180 },
      west: { type: Number, min: -180, max: 180 },
    },
    source: { ...requiredText, enum: ['overpass', 'file'] },
    found: amount,
    imported: amount,
    updated: amount,
    skipped: amount,
    importedBy: ref('User'),
    raw: { type: [Schema.Types.Mixed], select: false },
  },
  { timestamps: true },
);

// Export the AreaImport model for database queries.
export const AreaImport = model('AreaImport', schema);

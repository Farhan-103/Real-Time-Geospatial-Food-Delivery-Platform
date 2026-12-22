// Store named sequences for unique agent codes.
import { model, Schema } from 'mongoose';
import { amount, requiredText } from './fields.js';
const schema = new Schema({ _id: requiredText, seq: amount }, { timestamps: true });

// Export the Counter model for database queries.
export const Counter = model('Counter', schema);

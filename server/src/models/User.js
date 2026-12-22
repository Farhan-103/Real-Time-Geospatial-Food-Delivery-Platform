// Store accounts used for login and role checks.
import { model, Schema } from 'mongoose';
import { point, requiredText, roles } from './fields.js';
const schema = new Schema(
  {
    name: { ...requiredText, minlength: 2, maxlength: 60 },
    email: { ...requiredText, lowercase: true, unique: true },
    passwordHash: { ...requiredText, select: false },
    role: { type: String, enum: roles, default: 'user', required: true },
    mustChangePassword: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    deliveryAddress: {
      type: new Schema(
        { location: point, text: String, note: String, updatedAt: Date },
        { _id: false },
      ),
    },
  },
  { timestamps: true },
);

// Export the User model for database queries.
export const User = model('User', schema);

import mongoose from 'mongoose';
import { ROLE_KEYS } from '../constants/rbac.js';
import { tenantGuard } from './plugins/tenantGuard.js';

const userSchema = new mongoose.Schema(
  {
    // null only for super admins
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'School',
      default: null,
      immutable: true,
      validate: {
        validator(value) {
          return this.role === 'super_admin' ? value === null : Boolean(value);
        },
        message: 'schoolId is required for school users and forbidden for super admins',
      },
    },
    role: { type: String, enum: ROLE_KEYS, required: true, immutable: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: String,
    passwordHash: { type: String, required: true, select: false },
    mustChangePassword: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    failedLogins: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, default: null, select: false },
    lastLoginAt: Date,
    linkedStudentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Student' }],
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', default: null },
  },
  { timestamps: true }
);

userSchema.index({ schoolId: 1, role: 1 });
userSchema.index({ schoolId: 1, createdAt: -1 });
userSchema.index({ schoolId: 1 }, { unique: true, partialFilterExpression: { role: 'principal' }, name: 'one_principal_per_school' });
userSchema.plugin(tenantGuard);

userSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.passwordHash;
    delete ret.failedLogins;
    delete ret.lockedUntil;
    delete ret.__v;
    return ret;
  },
});

export const User = mongoose.model('User', userSchema);

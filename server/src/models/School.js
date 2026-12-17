import mongoose from 'mongoose';
import { SCHOOL_STATUSES } from '../constants/schoolStatus.js';

const person = { name: String, phone: String, email: String };

const schoolSchema = new mongoose.Schema(
  {
    schoolCode: { type: String, required: true, unique: true, immutable: true },
    name: { type: String, required: true, trim: true },
    status: { type: String, enum: SCHOOL_STATUSES, default: 'pending', index: true },
    statusReason: String,
    source: { type: String, enum: ['super_admin', 'self_registration'], required: true },
    email: { type: String, lowercase: true },
    phone: String,
    website: String,
    address: { line1: String, line2: String, city: { type: String }, state: String, postalCode: String, country: String },
    vicePrincipal: person,
    registrationNumber: String,
    affiliationNumber: String,
    affiliationBoard: String,
    establishedYear: Number,
    academicSession: String,
    timings: { opens: String, closes: String },
    totalBuildings: Number,
    totalFloors: Number,
    landAreaSqM: Number,
    facilities: [String],
    emergencyContacts: [{ _id: false, name: String, relation: String, phone: String }],
    approvedAt: Date,
  },
  { timestamps: true }
);

schoolSchema.index({ name: 1 });
schoolSchema.index({ createdAt: -1 });

export const School = mongoose.model('School', schoolSchema);

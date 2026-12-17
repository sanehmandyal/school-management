import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

const studentSchema = new Schema(
  {
    schoolId: schoolIdField,
    studentCode: { type: String, required: true, immutable: true },
    admissionNumber: { type: String, required: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    dateOfBirth: Date,
    gender: { type: String, enum: ['male', 'female', 'other'] },
    bloodGroup: { type: String, trim: true },
    photoUrl: String,
    phone: String,
    email: { type: String, lowercase: true, trim: true },
    address: {
      line1: String,
      city: String,
      state: String,
      postalCode: String,
      country: String,
    },
    parent: {
      fatherName: String,
      motherName: String,
      guardianName: String,
      guardianRelation: String,
      phone: String,
      email: { type: String, lowercase: true, trim: true },
      emergencyContact: String,
    },
    sessionId: { type: Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    classId: { type: Schema.Types.ObjectId, ref: 'SchoolClass', default: null },
    sectionId: { type: Schema.Types.ObjectId, ref: 'Section', default: null },
    rollNumber: { type: String, trim: true },
    admissionDate: { type: Date, default: Date.now },
    previousSchool: String,
    house: String,
    status: { type: String, enum: ['active', 'promoted', 'transferred', 'archived'], default: 'active', index: true },
    transferDetails: {
      transferredAt: Date,
      destinationSchool: String,
      reason: String,
    },
    documents: [{ _id: false, name: String, type: String, url: String }],
  },
  { timestamps: true }
);

studentSchema.index({ schoolId: 1, studentCode: 1 }, { unique: true });
studentSchema.index({ schoolId: 1, admissionNumber: 1 }, { unique: true });
studentSchema.index({ schoolId: 1, classId: 1, sectionId: 1, status: 1 });
studentSchema.index({ schoolId: 1, fullName: 1 });
studentSchema.plugin(tenantGuard);

export const Student = mongoose.model('Student', studentSchema);

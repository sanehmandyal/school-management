import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

export const STAFF_CATEGORIES = [
  'teaching',
  'non_teaching',
  'administrative',
  'security',
  'cleaning',
  'maintenance',
  'driver',
  'support',
];

const staffSchema = new Schema(
  {
    schoolId: schoolIdField,
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    employeeCode: { type: String, required: true, immutable: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: STAFF_CATEGORIES, required: true, default: 'teaching' },
    email: { type: String, lowercase: true, trim: true },
    phone: String,
    gender: { type: String, enum: ['male', 'female', 'other'] },
    dateOfBirth: Date,
    photoUrl: String,
    address: { line1: String, city: String, state: String, postalCode: String },
    designation: { type: String, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    qualification: String,
    experienceYears: { type: Number, min: 0, default: 0 },
    joiningDate: { type: Date, default: Date.now },
    salary: {
      basic: { type: Number, min: 0, default: 0 },
      allowances: { type: Number, min: 0, default: 0 },
      deductions: { type: Number, min: 0, default: 0 },
    },
    employmentStatus: { type: String, enum: ['active', 'on_leave', 'resigned', 'terminated'], default: 'active' },
    assignedClasses: [
      {
        _id: false,
        classId: { type: Schema.Types.ObjectId, ref: 'SchoolClass' },
        sectionId: { type: Schema.Types.ObjectId, ref: 'Section' },
        subjectId: { type: Schema.Types.ObjectId, ref: 'Subject' },
      },
    ],
    emergencyContact: { name: String, relation: String, phone: String },
    documents: [{ _id: false, name: String, type: String, url: String }],
  },
  { timestamps: true }
);

staffSchema.index({ schoolId: 1, employeeCode: 1 }, { unique: true });
staffSchema.index({ schoolId: 1, category: 1, employmentStatus: 1 });
staffSchema.index({ schoolId: 1, departmentId: 1 });
staffSchema.plugin(tenantGuard);

const staffLeaveSchema = new Schema(
  {
    schoolId: schoolIdField,
    staffId: { type: Schema.Types.ObjectId, ref: 'Staff', required: true },
    leaveType: { type: String, enum: ['casual', 'sick', 'earned', 'unpaid'], required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    reason: { type: String, trim: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);
staffLeaveSchema.index({ schoolId: 1, staffId: 1, createdAt: -1 });
staffLeaveSchema.plugin(tenantGuard);

const salaryRecordSchema = new Schema(
  {
    schoolId: schoolIdField,
    staffId: { type: Schema.Types.ObjectId, ref: 'Staff', required: true },
    month: { type: String, required: true }, // YYYY-MM
    basic: { type: Number, min: 0, required: true },
    allowances: { type: Number, min: 0, default: 0 },
    deductions: { type: Number, min: 0, default: 0 },
    netPaid: { type: Number, min: 0, required: true },
    status: { type: String, enum: ['pending', 'paid'], default: 'pending' },
    paidAt: Date,
    reference: String,
  },
  { timestamps: true }
);
salaryRecordSchema.index({ schoolId: 1, staffId: 1, month: 1 }, { unique: true });
salaryRecordSchema.plugin(tenantGuard);

export const Staff = mongoose.model('Staff', staffSchema);
export const StaffLeave = mongoose.model('StaffLeave', staffLeaveSchema);
export const SalaryRecord = mongoose.model('SalaryRecord', salaryRecordSchema);

import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

export { School } from './School.js';
export { User } from './User.js';
export { Student } from './Student.js';
export { Staff, StaffLeave, SalaryRecord } from './Staff.js';
export {
  AcademicSession, Department, SchoolClass, Section, Subject,
  Timetable, Examination, ExamResult, Homework, AcademicEvent,
} from './Academic.js';
export { Attendance } from './Attendance.js';
export { Fee, Transaction } from './Finance.js';
export { Building, Floor, Room } from './Infrastructure.js';
export { Asset, AssetAssignment } from './Asset.js';
export { MaintenanceRequest } from './Maintenance.js';
export { Supplier, InventoryItem, Purchase } from './Inventory.js';
export { LibraryBook, BookIssue } from './Library.js';
export { Vehicle, Route } from './Transport.js';
export { SafetyInspection } from './Safety.js';
export { Announcement, Notification, StudentLeaveRequest } from './Communication.js';
export { Document } from './Document.js';

const { Schema } = mongoose;
const model = (name, schema) => mongoose.model(name, schema);

export const Permission = model('Permission', new Schema({
  key: { type: String, required: true, unique: true },
  description: String,
}));

export const Role = model('Role', new Schema({
  key: { type: String, required: true, unique: true },
  label: String,
  rank: Number,
  scope: { type: String, enum: ['platform', 'school'] },
  permissions: [String],
}));

// One document per refresh token. Rotation keeps `family` and issues a new token.
const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    family: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    rotatedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true },
    userAgent: String,
    ip: String,
  },
  { timestamps: true }
);
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const Session = model('Session', sessionSchema);

const auditSchema = new Schema(
  {
    schoolId: { type: Schema.Types.ObjectId, ref: 'School', default: null },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: String,
    action: { type: String, required: true },
    targetType: String,
    targetId: String,
    meta: Schema.Types.Mixed,
    ip: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
auditSchema.index({ schoolId: 1, createdAt: -1 });
auditSchema.index({ createdAt: -1 });
auditSchema.plugin(tenantGuard);
export const AuditLog = model('AuditLog', auditSchema);

export const Counter = model('Counter', new Schema({ _id: String, seq: { type: Number, default: 0 } }));

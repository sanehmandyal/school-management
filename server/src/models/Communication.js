import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

const announcementSchema = new Schema(
  {
    schoolId: { type: Schema.Types.ObjectId, ref: 'School', default: null, immutable: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    audience: { type: String, enum: ['all', 'staff', 'teachers', 'parents', 'students'], default: 'all' },
    priority: { type: String, enum: ['normal', 'important', 'emergency'], default: 'normal' },
    publishedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: Date,
  },
  { timestamps: true }
);
announcementSchema.index({ schoolId: 1, createdAt: -1 });
announcementSchema.plugin(tenantGuard);

const notificationSchema = new Schema(
  {
    schoolId: schoolIdField,
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    targetRole: String,
    channel: { type: String, enum: ['in_app', 'email', 'sms', 'whatsapp'], default: 'in_app' },
    type: { type: String, enum: ['fee_reminder', 'attendance_alert', 'exam', 'maintenance', 'emergency', 'general'], default: 'general' },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    status: { type: String, enum: ['queued', 'sent', 'read'], default: 'sent' },
    readAt: Date,
    meta: Schema.Types.Mixed,
  },
  { timestamps: true }
);
notificationSchema.index({ schoolId: 1, userId: 1, createdAt: -1 });
notificationSchema.plugin(tenantGuard);

const studentLeaveSchema = new Schema(
  {
    schoolId: schoolIdField,
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
    parentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    reason: { type: String, required: true, trim: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);
studentLeaveSchema.index({ schoolId: 1, studentId: 1, createdAt: -1 });
studentLeaveSchema.plugin(tenantGuard);

export const Announcement = mongoose.model('Announcement', announcementSchema);
export const Notification = mongoose.model('Notification', notificationSchema);
export const StudentLeaveRequest = mongoose.model('StudentLeaveRequest', studentLeaveSchema);

import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

const attendanceSchema = new Schema(
  {
    schoolId: schoolIdField,
    subjectType: { type: String, enum: ['student', 'staff'], required: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', default: null },
    staffId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },
    classId: { type: Schema.Types.ObjectId, ref: 'SchoolClass', default: null },
    sectionId: { type: Schema.Types.ObjectId, ref: 'Section', default: null },
    sessionId: { type: Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    date: { type: String, required: true }, // YYYY-MM-DD
    status: { type: String, enum: ['present', 'absent', 'late', 'leave'], required: true },
    checkIn: String,
    checkOut: String,
    remarks: String,
    markedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

attendanceSchema.index(
  { schoolId: 1, date: 1, studentId: 1 },
  { unique: true, partialFilterExpression: { subjectType: 'student' } }
);
attendanceSchema.index(
  { schoolId: 1, date: 1, staffId: 1 },
  { unique: true, partialFilterExpression: { subjectType: 'staff' } }
);
attendanceSchema.index({ schoolId: 1, subjectType: 1, date: -1 });
attendanceSchema.plugin(tenantGuard);

export const Attendance = mongoose.model('Attendance', attendanceSchema);

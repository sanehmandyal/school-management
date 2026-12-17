import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

const sessionSchema = new Schema(
  {
    schoolId: schoolIdField,
    name: { type: String, required: true, trim: true }, // e.g. 2026-27
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isCurrent: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'archived'], default: 'active' },
  },
  { timestamps: true }
);
sessionSchema.index({ schoolId: 1, name: 1 }, { unique: true });
sessionSchema.plugin(tenantGuard);

const departmentSchema = new Schema(
  {
    schoolId: schoolIdField,
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true },
    headStaffId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },
    description: String,
  },
  { timestamps: true }
);
departmentSchema.index({ schoolId: 1, name: 1 }, { unique: true });
departmentSchema.plugin(tenantGuard);

const classSchema = new Schema(
  {
    schoolId: schoolIdField,
    name: { type: String, required: true, trim: true }, // e.g. Grade 10
    numericLevel: { type: Number, default: 0 },
    description: String,
  },
  { timestamps: true }
);
classSchema.index({ schoolId: 1, name: 1 }, { unique: true });
classSchema.plugin(tenantGuard);

const sectionSchema = new Schema(
  {
    schoolId: schoolIdField,
    classId: { type: Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
    name: { type: String, required: true, trim: true }, // e.g. A
    classTeacherId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },
    capacity: { type: Number, min: 1, default: 40 },
    roomNumber: String,
  },
  { timestamps: true }
);
sectionSchema.index({ schoolId: 1, classId: 1, name: 1 }, { unique: true });
sectionSchema.plugin(tenantGuard);

const subjectSchema = new Schema(
  {
    schoolId: schoolIdField,
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    type: { type: String, enum: ['core', 'elective', 'practical'], default: 'core' },
  },
  { timestamps: true }
);
subjectSchema.index({ schoolId: 1, name: 1 }, { unique: true });
subjectSchema.plugin(tenantGuard);

const timetableSchema = new Schema(
  {
    schoolId: schoolIdField,
    sessionId: { type: Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    classId: { type: Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
    sectionId: { type: Schema.Types.ObjectId, ref: 'Section', required: true },
    dayOfWeek: { type: String, enum: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], required: true },
    periods: [
      {
        _id: false,
        periodNumber: { type: Number, required: true },
        startTime: String,
        endTime: String,
        subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
        teacherId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },
        room: String,
      },
    ],
  },
  { timestamps: true }
);
timetableSchema.index({ schoolId: 1, classId: 1, sectionId: 1, dayOfWeek: 1 }, { unique: true });
timetableSchema.plugin(tenantGuard);

const examinationSchema = new Schema(
  {
    schoolId: schoolIdField,
    sessionId: { type: Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ['unit', 'midterm', 'final', 'practical'], default: 'midterm' },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: { type: String, enum: ['scheduled', 'ongoing', 'completed'], default: 'scheduled' },
    schedules: [
      {
        _id: false,
        classId: { type: Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
        subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
        date: { type: Date, required: true },
        startTime: String,
        endTime: String,
        maxMarks: { type: Number, min: 1, default: 100 },
        passingMarks: { type: Number, min: 0, default: 33 },
        room: String,
      },
    ],
  },
  { timestamps: true }
);
examinationSchema.index({ schoolId: 1, startDate: -1 });
examinationSchema.plugin(tenantGuard);

const examResultSchema = new Schema(
  {
    schoolId: schoolIdField,
    examinationId: { type: Schema.Types.ObjectId, ref: 'Examination', required: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
    classId: { type: Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
    sectionId: { type: Schema.Types.ObjectId, ref: 'Section', default: null },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    marksObtained: { type: Number, min: 0, required: true },
    maxMarks: { type: Number, min: 1, default: 100 },
    grade: String,
    remarks: String,
  },
  { timestamps: true }
);
examResultSchema.index({ schoolId: 1, examinationId: 1, studentId: 1, subjectId: 1 }, { unique: true });
examResultSchema.plugin(tenantGuard);

const homeworkSchema = new Schema(
  {
    schoolId: schoolIdField,
    sessionId: { type: Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    classId: { type: Schema.Types.ObjectId, ref: 'SchoolClass', required: true },
    sectionId: { type: Schema.Types.ObjectId, ref: 'Section', default: null },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },
    title: { type: String, required: true, trim: true },
    description: String,
    dueDate: { type: Date, required: true },
  },
  { timestamps: true }
);
homeworkSchema.index({ schoolId: 1, classId: 1, dueDate: -1 });
homeworkSchema.plugin(tenantGuard);

const academicEventSchema = new Schema(
  {
    schoolId: schoolIdField,
    sessionId: { type: Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    title: { type: String, required: true, trim: true },
    type: { type: String, enum: ['holiday', 'event', 'exam', 'meeting'], default: 'event' },
    startDate: { type: Date, required: true },
    endDate: Date,
    description: String,
  },
  { timestamps: true }
);
academicEventSchema.index({ schoolId: 1, startDate: 1 });
academicEventSchema.plugin(tenantGuard);

export const AcademicSession = mongoose.model('AcademicSession', sessionSchema);
export const Department = mongoose.model('Department', departmentSchema);
export const SchoolClass = mongoose.model('SchoolClass', classSchema);
export const Section = mongoose.model('Section', sectionSchema);
export const Subject = mongoose.model('Subject', subjectSchema);
export const Timetable = mongoose.model('Timetable', timetableSchema);
export const Examination = mongoose.model('Examination', examinationSchema);
export const ExamResult = mongoose.model('ExamResult', examResultSchema);
export const Homework = mongoose.model('Homework', homeworkSchema);
export const AcademicEvent = mongoose.model('AcademicEvent', academicEventSchema);

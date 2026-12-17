import { z } from 'zod';
import { STAFF_CATEGORIES } from './models/Staff.js';
import { optional, realEmail, realName, strictPhone, text } from './utils/validationRules.js';

const name = realName();
const email = realEmail;
const phone = strictPhone;
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid ID');
const optId = z.union([z.literal(''), z.null(), objectId]).optional().transform((v) => (v === '' ? null : v));
const isoDate = z.coerce.date();
const optDate = z.union([z.literal(''), z.null(), isoDate]).optional().transform((v) => (v === '' ? null : v));
const paging = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
};

// Students
export const studentCreateSchema = z.strictObject({
  admissionNumber: text(40).min(1, 'Admission number is required'),
  fullName: name,
  dateOfBirth: optDate,
  gender: z.enum(['male', 'female', 'other']).optional(),
  bloodGroup: text(10).optional(),
  phone: optional(phone),
  email: optional(email),
  address: z.strictObject({
    line1: text(200).optional(),
    city: text(80).optional(),
    state: text(80).optional(),
    postalCode: text(20).optional(),
    country: text(80).optional(),
  }).optional(),
  parent: z.strictObject({
    fatherName: text(120).optional(),
    motherName: text(120).optional(),
    guardianName: text(120).optional(),
    guardianRelation: text(60).optional(),
    phone: optional(phone),
    email: optional(email),
    emergencyContact: optional(phone),
  }).optional(),
  sessionId: optId,
  classId: optId,
  sectionId: optId,
  rollNumber: text(20).optional(),
  admissionDate: optDate,
  previousSchool: text(160).optional(),
  house: text(60).optional(),
});

export const studentUpdateSchema = studentCreateSchema.partial().extend({
  status: z.enum(['active', 'promoted', 'transferred', 'archived']).optional(),
});

export const studentQuerySchema = z.strictObject({
  ...paging,
  search: text(80).optional(),
  classId: optId,
  sectionId: optId,
  status: z.enum(['active', 'promoted', 'transferred', 'archived']).optional(),
});

export const studentPromoteSchema = z.strictObject({
  studentIds: z.array(objectId).min(1).max(200),
  targetClassId: objectId,
  targetSectionId: optId,
  targetSessionId: optId,
});

export const studentTransferSchema = z.strictObject({
  destinationSchool: text(160).min(2),
  reason: text(300).optional(),
});

// Staff
export const staffCreateSchema = z.strictObject({
  name,
  category: z.enum(STAFF_CATEGORIES).default('teaching'),
  email: optional(email),
  phone: optional(phone),
  gender: z.enum(['male', 'female', 'other']).optional(),
  dateOfBirth: optDate,
  address: z.strictObject({
    line1: text(200).optional(),
    city: text(80).optional(),
    state: text(80).optional(),
    postalCode: text(20).optional(),
  }).optional(),
  designation: text(100).optional(),
  departmentId: optId,
  qualification: text(120).optional(),
  experienceYears: z.coerce.number().min(0).max(60).default(0),
  joiningDate: optDate,
  salary: z.strictObject({
    basic: z.coerce.number().min(0).default(0),
    allowances: z.coerce.number().min(0).default(0),
    deductions: z.coerce.number().min(0).default(0),
  }).optional(),
  employmentStatus: z.enum(['active', 'on_leave', 'resigned', 'terminated']).default('active'),
  emergencyContact: z.strictObject({
    name: text(120).optional(),
    relation: text(60).optional(),
    phone: optional(phone),
  }).optional(),
});

export const staffUpdateSchema = staffCreateSchema.partial();

export const staffQuerySchema = z.strictObject({
  ...paging,
  search: text(80).optional(),
  category: z.enum(STAFF_CATEGORIES).optional(),
  departmentId: optId,
  employmentStatus: z.enum(['active', 'on_leave', 'resigned', 'terminated']).optional(),
});

export const leaveCreateSchema = z.strictObject({
  staffId: objectId,
  leaveType: z.enum(['casual', 'sick', 'earned', 'unpaid']),
  startDate: isoDate,
  endDate: isoDate,
  reason: text(300).optional(),
});

export const leaveReviewSchema = z.strictObject({
  status: z.enum(['approved', 'rejected']),
});

export const salaryCreateSchema = z.strictObject({
  staffId: objectId,
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Use YYYY-MM'),
  basic: z.coerce.number().min(0),
  allowances: z.coerce.number().min(0).default(0),
  deductions: z.coerce.number().min(0).default(0),
  status: z.enum(['pending', 'paid']).default('paid'),
  reference: text(80).optional(),
});

// Academics
export const sessionSchema = z.strictObject({
  name: z.string().trim().regex(/^\d{4}-\d{2,4}$/, 'Use a format like 2026-27'),
  startDate: isoDate,
  endDate: isoDate,
  isCurrent: z.boolean().optional(),
});

export const departmentSchema = z.strictObject({
  name,
  code: text(20).optional(),
  headStaffId: optId,
  description: text(300).optional(),
});

export const classSchema = z.strictObject({
  name,
  numericLevel: z.coerce.number().int().min(0).max(20).default(0),
  description: text(200).optional(),
});

export const sectionSchema = z.strictObject({
  classId: objectId,
  name: text(20).min(1),
  classTeacherId: optId,
  capacity: z.coerce.number().int().min(1).max(300).default(40),
  roomNumber: text(40).optional(),
});

export const subjectSchema = z.strictObject({
  name,
  code: text(20).optional(),
  departmentId: optId,
  type: z.enum(['core', 'elective', 'practical']).default('core'),
});

export const timetableSchema = z.strictObject({
  sessionId: optId,
  classId: objectId,
  sectionId: objectId,
  dayOfWeek: z.enum(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']),
  periods: z.array(z.strictObject({
    periodNumber: z.coerce.number().int().min(1).max(15),
    startTime: text(10).optional(),
    endTime: text(10).optional(),
    subjectId: objectId,
    teacherId: optId,
    room: text(40).optional(),
  })).min(1).max(15),
});

export const examinationSchema = z.strictObject({
  sessionId: optId,
  name,
  type: z.enum(['unit', 'midterm', 'final', 'practical']).default('midterm'),
  startDate: isoDate,
  endDate: isoDate,
  status: z.enum(['scheduled', 'ongoing', 'completed']).default('scheduled'),
  schedules: z.array(z.strictObject({
    classId: objectId,
    subjectId: objectId,
    date: isoDate,
    startTime: text(10).optional(),
    endTime: text(10).optional(),
    maxMarks: z.coerce.number().min(1).default(100),
    passingMarks: z.coerce.number().min(0).default(33),
    room: text(40).optional(),
  })).optional(),
});

export const examResultSchema = z.strictObject({
  examinationId: objectId,
  studentId: objectId,
  classId: objectId,
  sectionId: optId,
  subjectId: objectId,
  marksObtained: z.coerce.number().min(0),
  maxMarks: z.coerce.number().min(1).default(100),
  grade: text(10).optional(),
  remarks: text(200).optional(),
});

export const homeworkSchema = z.strictObject({
  sessionId: optId,
  classId: objectId,
  sectionId: optId,
  subjectId: objectId,
  teacherId: optId,
  title: name,
  description: text(1000).optional(),
  dueDate: isoDate,
});

export const academicEventSchema = z.strictObject({
  sessionId: optId,
  title: name,
  type: z.enum(['holiday', 'event', 'exam', 'meeting']).default('event'),
  startDate: isoDate,
  endDate: optDate,
  description: text(400).optional(),
});

// Attendance
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const studentAttendanceMarkSchema = z.strictObject({
  date: dateString,
  classId: objectId,
  sectionId: optId,
  sessionId: optId,
  records: z.array(z.strictObject({
    studentId: objectId,
    status: z.enum(['present', 'absent', 'late', 'leave']),
    remarks: text(200).optional(),
  })).min(1).max(200),
});

export const staffAttendanceMarkSchema = z.strictObject({
  date: dateString,
  records: z.array(z.strictObject({
    staffId: objectId,
    status: z.enum(['present', 'absent', 'late', 'leave']),
    checkIn: text(10).optional(),
    checkOut: text(10).optional(),
    remarks: text(200).optional(),
  })).min(1).max(200),
});

export const attendanceQuerySchema = z.strictObject({
  subjectType: z.enum(['student', 'staff']).default('student'),
  date: dateString.optional(),
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  classId: optId,
  sectionId: optId,
});

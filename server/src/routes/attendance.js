import { Router } from 'express';
import { AcademicSession, Attendance, SchoolClass, Section, Staff, Student } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  attendanceQuerySchema,
  staffAttendanceMarkSchema,
  studentAttendanceMarkSchema,
} from '../validatorsPhase2.js';
import { audit } from '../utils/http.js';
import { ensureSameSchool } from '../utils/tenant.js';

export const attendanceRouter = Router();

attendanceRouter.get('/', requirePermission('school:attendance:read'), validate(attendanceQuerySchema, 'query'), async (req, res) => {
  const { subjectType, date, month, classId, sectionId } = req.input;
  const filter = { schoolId: req.schoolId, subjectType };
  if (date) filter.date = date;
  else if (month) filter.date = { $regex: `^${month}-` };
  if (classId) filter.classId = classId;
  if (sectionId) filter.sectionId = sectionId;

  const items = await Attendance.find(filter)
    .populate({ path: 'studentId', select: 'fullName studentCode rollNumber', match: { schoolId: req.schoolId } })
    .populate({ path: 'staffId', select: 'name employeeCode designation category', match: { schoolId: req.schoolId } })
    .populate({ path: 'classId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'sectionId', select: 'name', match: { schoolId: req.schoolId } })
    .sort({ date: -1, createdAt: -1 })
    .limit(500)
    .lean();

  const summary = { present: 0, absent: 0, late: 0, leave: 0, total: items.length };
  for (const row of items) {
    if (summary[row.status] !== undefined) summary[row.status] += 1;
  }
  const presentEquivalent = summary.present + summary.late;
  summary.percentage = summary.total ? Math.round((presentEquivalent / summary.total) * 100) : 0;

  res.json({ items, summary });
});

attendanceRouter.post('/students', requirePermission('school:attendance:write'), validate(studentAttendanceMarkSchema), async (req, res) => {
  const { date, classId, sectionId, sessionId, records } = req.input;
  await Promise.all([
    ensureSameSchool(SchoolClass, classId, req.schoolId, 'Class'),
    ensureSameSchool(Section, sectionId, req.schoolId, 'Section'),
    ensureSameSchool(AcademicSession, sessionId, req.schoolId, 'Academic session'),
    ...records.map((r) => ensureSameSchool(Student, r.studentId, req.schoolId, 'Student')),
  ]);

  const ops = records.map((r) => ({
    updateOne: {
      filter: { schoolId: req.schoolId, subjectType: 'student', date, studentId: r.studentId },
      update: {
        $set: {
          schoolId: req.schoolId,
          subjectType: 'student',
          studentId: r.studentId,
          classId,
          sectionId: sectionId ?? null,
          sessionId: sessionId ?? null,
          date,
          status: r.status,
          remarks: r.remarks,
          markedBy: req.user._id,
        },
      },
      upsert: true,
    },
  }));
  await Attendance.bulkWrite(ops);
  await audit(req, 'attendance.students_marked', {
    schoolId: req.schoolId,
    meta: { date, count: records.length },
  });
  res.json({ saved: records.length, date });
});

attendanceRouter.post('/staff', requirePermission('school:attendance:write'), validate(staffAttendanceMarkSchema), async (req, res) => {
  const { date, records } = req.input;
  await Promise.all(records.map((r) => ensureSameSchool(Staff, r.staffId, req.schoolId, 'Staff member')));

  const ops = records.map((r) => ({
    updateOne: {
      filter: { schoolId: req.schoolId, subjectType: 'staff', date, staffId: r.staffId },
      update: {
        $set: {
          schoolId: req.schoolId,
          subjectType: 'staff',
          staffId: r.staffId,
          date,
          status: r.status,
          checkIn: r.checkIn,
          checkOut: r.checkOut,
          remarks: r.remarks,
          markedBy: req.user._id,
        },
      },
      upsert: true,
    },
  }));
  await Attendance.bulkWrite(ops);
  await audit(req, 'attendance.staff_marked', {
    schoolId: req.schoolId,
    meta: { date, count: records.length },
  });
  res.json({ saved: records.length, date });
});

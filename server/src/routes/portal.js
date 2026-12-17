import { Router } from 'express';
import {
  AcademicEvent, Announcement, Attendance, ExamResult, Fee,
  Homework, Student, StudentLeaveRequest, Timetable,
} from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { studentLeaveSchema } from '../validatorsPhase5.js';
import { forbidden, notFound } from '../utils/errors.js';
import { audit } from '../utils/http.js';

export const portalRouter = Router();

async function loadStudentOverview(schoolId, studentId) {
  const student = await Student.findOne({ _id: studentId, schoolId })
    .populate({ path: 'classId', select: 'name', match: { schoolId } })
    .populate({ path: 'sectionId', select: 'name', match: { schoolId } })
    .populate({ path: 'sessionId', select: 'name', match: { schoolId } })
    .lean();
  if (!student) throw notFound('Student');

  const classId = student.classId?._id;
  const sectionId = student.sectionId?._id;
  const [attendance, homework, results, fees, timetable, announcements, events, leaves] = await Promise.all([
    Attendance.find({ schoolId, subjectType: 'student', studentId }).sort({ date: -1 }).limit(30).lean(),
    classId ? Homework.find({ schoolId, classId }).populate({ path: 'subjectId', select: 'name', match: { schoolId } }).sort({ dueDate: -1 }).limit(20).lean() : [],
    ExamResult.find({ schoolId, studentId })
      .populate({ path: 'examinationId', select: 'name type', match: { schoolId } })
      .populate({ path: 'subjectId', select: 'name', match: { schoolId } })
      .sort({ createdAt: -1 })
      .lean(),
    Fee.find({ schoolId, studentId }).sort({ dueDate: -1 }).lean(),
    classId && sectionId ? Timetable.find({ schoolId, classId, sectionId })
      .populate({ path: 'periods.subjectId', select: 'name', match: { schoolId } })
      .populate({ path: 'periods.teacherId', select: 'name', match: { schoolId } })
      .lean() : [],
    Announcement.find({ schoolId: { $in: [schoolId, null] } }).sort({ createdAt: -1 }).limit(15).lean(),
    AcademicEvent.find({ schoolId }).sort({ startDate: 1 }).limit(15).lean(),
    StudentLeaveRequest.find({ schoolId, studentId }).sort({ createdAt: -1 }).limit(15).lean(),
  ]);

  return { student, attendance, homework, results, fees, timetable, announcements, events, leaves };
}

// Parent Portal
portalRouter.get('/children', requirePermission('school:portal:parent'), async (req, res) => {
  const ids = req.user.linkedStudentIds ?? [];
  const children = await Student.find({ _id: { $in: ids }, schoolId: req.schoolId })
    .populate({ path: 'classId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'sectionId', select: 'name', match: { schoolId: req.schoolId } })
    .lean();
  res.json({ children });
});

portalRouter.get('/children/:studentId/overview', requirePermission('school:portal:parent'), async (req, res) => {
  const linked = (req.user.linkedStudentIds ?? []).map(String);
  if (!linked.includes(req.params.studentId)) {
    throw forbidden('You can only access your linked children');
  }
  const overview = await loadStudentOverview(req.schoolId, req.params.studentId);
  res.json(overview);
});

portalRouter.post('/children/:studentId/leave', requirePermission('school:portal:parent'), validate(studentLeaveSchema), async (req, res) => {
  const linked = (req.user.linkedStudentIds ?? []).map(String);
  if (!linked.includes(req.params.studentId)) {
    throw forbidden('You can only submit leave for your linked children');
  }
  const leave = await StudentLeaveRequest.create({
    ...req.input,
    schoolId: req.schoolId,
    studentId: req.params.studentId,
    parentId: req.user._id,
  });
  await audit(req, 'portal.student_leave_requested', { schoolId: req.schoolId, targetType: 'StudentLeaveRequest', targetId: leave._id });
  res.status(201).json({ leave });
});

// Student Portal
portalRouter.get('/me', requirePermission('school:portal:student'), async (req, res) => {
  if (!req.user.studentId) throw notFound('Linked student profile');
  const overview = await loadStudentOverview(req.schoolId, req.user.studentId);
  res.json(overview);
});

import { Router } from 'express';
import { AcademicSession, Attendance, SchoolClass, Section, Student } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  studentCreateSchema,
  studentPromoteSchema,
  studentQuerySchema,
  studentTransferSchema,
  studentUpdateSchema,
} from '../validatorsPhase2.js';
import { audit, escapeRegex, pageResult } from '../utils/http.js';
import { ensureSameSchool, loadTenantDoc, nextTenantCode } from '../utils/tenant.js';

export const studentsRouter = Router();

async function validateStudentRefs(schoolId, input) {
  await Promise.all([
    ensureSameSchool(AcademicSession, input.sessionId, schoolId, 'Academic session'),
    ensureSameSchool(SchoolClass, input.classId, schoolId, 'Class'),
    ensureSameSchool(Section, input.sectionId, schoolId, 'Section'),
  ]);
}

studentsRouter.get('/', requirePermission('school:students:read'), validate(studentQuerySchema, 'query'), async (req, res) => {
  const { page, limit, search, classId, sectionId, status } = req.input;
  const filter = { schoolId: req.schoolId };
  if (classId) filter.classId = classId;
  if (sectionId) filter.sectionId = sectionId;
  if (status) filter.status = status;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ fullName: rx }, { admissionNumber: rx }, { studentCode: rx }, { rollNumber: rx }];
  }
  const [items, total] = await Promise.all([
    Student.find(filter)
      .populate({ path: 'classId', select: 'name', match: { schoolId: req.schoolId } })
      .populate({ path: 'sectionId', select: 'name', match: { schoolId: req.schoolId } })
      .populate({ path: 'sessionId', select: 'name', match: { schoolId: req.schoolId } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Student.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, req.input));
});

studentsRouter.get('/export', requirePermission('school:students:read'), validate(studentQuerySchema, 'query'), async (req, res) => {
  const { search, classId, sectionId, status } = req.input;
  const filter = { schoolId: req.schoolId };
  if (classId) filter.classId = classId;
  if (sectionId) filter.sectionId = sectionId;
  if (status) filter.status = status;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ fullName: rx }, { admissionNumber: rx }, { studentCode: rx }];
  }
  const rows = await Student.find(filter)
    .populate({ path: 'classId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'sectionId', select: 'name', match: { schoolId: req.schoolId } })
    .sort({ fullName: 1 })
    .limit(2000)
    .lean();

  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const header = ['Student ID', 'Admission No', 'Full Name', 'Class', 'Section', 'Roll No', 'Gender', 'Parent Phone', 'Status'];
  const lines = [
    header.join(','),
    ...rows.map((s) => [
      s.studentCode,
      s.admissionNumber,
      s.fullName,
      s.classId?.name || '',
      s.sectionId?.name || '',
      s.rollNumber || '',
      s.gender || '',
      s.parent?.phone || s.phone || '',
      s.status,
    ].map(esc).join(',')),
  ];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="students.csv"');
  res.send(lines.join('\n'));
});

studentsRouter.get('/:id', requirePermission('school:students:read'), async (req, res) => {
  const student = await loadTenantDoc(Student, req.params.id, req.schoolId, 'Student');
  await student.populate([
    { path: 'classId', select: 'name', match: { schoolId: req.schoolId } },
    { path: 'sectionId', select: 'name', match: { schoolId: req.schoolId } },
    { path: 'sessionId', select: 'name', match: { schoolId: req.schoolId } },
  ]);
  const attendanceStats = await Attendance.aggregate([
    { $match: { schoolId: req.schoolId, subjectType: 'student', studentId: student._id } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  res.json({ student, attendanceStats });
});

studentsRouter.post('/', requirePermission('school:students:write'), validate(studentCreateSchema), async (req, res) => {
  await validateStudentRefs(req.schoolId, req.input);
  const studentCode = await nextTenantCode(req.schoolId, 'student', 'STU', { withYear: true });
  const student = await Student.create({ ...req.input, schoolId: req.schoolId, studentCode });
  await audit(req, 'student.created', { schoolId: req.schoolId, targetType: 'Student', targetId: student._id, meta: { studentCode } });
  res.status(201).json({ student });
});

studentsRouter.patch('/:id', requirePermission('school:students:write'), validate(studentUpdateSchema), async (req, res) => {
  const student = await loadTenantDoc(Student, req.params.id, req.schoolId, 'Student');
  await validateStudentRefs(req.schoolId, req.input);
  student.set(req.input);
  await student.save();
  await audit(req, 'student.updated', { schoolId: req.schoolId, targetType: 'Student', targetId: student._id });
  res.json({ student });
});

studentsRouter.post('/:id/archive', requirePermission('school:students:write'), async (req, res) => {
  const student = await loadTenantDoc(Student, req.params.id, req.schoolId, 'Student');
  student.status = 'archived';
  await student.save();
  await audit(req, 'student.archived', { schoolId: req.schoolId, targetType: 'Student', targetId: student._id });
  res.json({ student });
});

studentsRouter.post('/:id/transfer', requirePermission('school:students:write'), validate(studentTransferSchema), async (req, res) => {
  const student = await loadTenantDoc(Student, req.params.id, req.schoolId, 'Student');
  student.status = 'transferred';
  student.transferDetails = {
    transferredAt: new Date(),
    destinationSchool: req.input.destinationSchool,
    reason: req.input.reason,
  };
  await student.save();
  await audit(req, 'student.transferred', { schoolId: req.schoolId, targetType: 'Student', targetId: student._id });
  res.json({ student });
});

studentsRouter.post('/promote', requirePermission('school:students:write'), validate(studentPromoteSchema), async (req, res) => {
  const { studentIds, targetClassId, targetSectionId, targetSessionId } = req.input;
  await Promise.all([
    ensureSameSchool(SchoolClass, targetClassId, req.schoolId, 'Target class'),
    ensureSameSchool(Section, targetSectionId, req.schoolId, 'Target section'),
    ensureSameSchool(AcademicSession, targetSessionId, req.schoolId, 'Target session'),
  ]);
  const update = { classId: targetClassId, status: 'promoted' };
  if (targetSectionId !== undefined) update.sectionId = targetSectionId;
  if (targetSessionId !== undefined) update.sessionId = targetSessionId;

  const result = await Student.updateMany(
    { _id: { $in: studentIds }, schoolId: req.schoolId },
    { $set: update }
  );
  await audit(req, 'student.promoted', {
    schoolId: req.schoolId,
    meta: { count: result.modifiedCount, targetClassId },
  });
  res.json({ promotedCount: result.modifiedCount });
});

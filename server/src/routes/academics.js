import { Router } from 'express';
import {
  AcademicEvent, AcademicSession, Department, Examination, ExamResult,
  Homework, SchoolClass, Section, Staff, Student, Subject, Timetable,
} from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  academicEventSchema, classSchema, departmentSchema, examinationSchema,
  examResultSchema, homeworkSchema, sectionSchema, sessionSchema,
  subjectSchema, timetableSchema,
} from '../validatorsPhase2.js';
import { audit } from '../utils/http.js';
import { ensureSameSchool, loadTenantDoc } from '../utils/tenant.js';

export const academicsRouter = Router();
const read = requirePermission('school:academics:read');
const write = requirePermission('school:academics:write');

// Sessions
academicsRouter.get('/sessions', read, async (req, res) => {
  const items = await AcademicSession.find({ schoolId: req.schoolId }).sort({ startDate: -1 }).lean();
  res.json({ items });
});

academicsRouter.post('/sessions', write, validate(sessionSchema), async (req, res) => {
  if (req.input.isCurrent) {
    await AcademicSession.updateMany({ schoolId: req.schoolId }, { $set: { isCurrent: false } });
  }
  const session = await AcademicSession.create({ ...req.input, schoolId: req.schoolId });
  await audit(req, 'academics.session_created', { schoolId: req.schoolId, targetType: 'AcademicSession', targetId: session._id });
  res.status(201).json({ session });
});

academicsRouter.patch('/sessions/:id/current', write, async (req, res) => {
  const session = await loadTenantDoc(AcademicSession, req.params.id, req.schoolId, 'Academic session');
  await AcademicSession.updateMany({ schoolId: req.schoolId }, { $set: { isCurrent: false } });
  session.isCurrent = true;
  await session.save();
  res.json({ session });
});

// Departments
academicsRouter.get('/departments', read, async (req, res) => {
  const items = await Department.find({ schoolId: req.schoolId })
    .populate({ path: 'headStaffId', select: 'name employeeCode', match: { schoolId: req.schoolId } })
    .sort({ name: 1 })
    .lean();
  res.json({ items });
});

academicsRouter.post('/departments', write, validate(departmentSchema), async (req, res) => {
  await ensureSameSchool(Staff, req.input.headStaffId, req.schoolId, 'Department head');
  const department = await Department.create({ ...req.input, schoolId: req.schoolId });
  res.status(201).json({ department });
});

academicsRouter.delete('/departments/:id', write, async (req, res) => {
  const doc = await loadTenantDoc(Department, req.params.id, req.schoolId, 'Department');
  await Department.deleteOne({ _id: doc._id, schoolId: req.schoolId });
  res.json({ deleted: true });
});

// Classes
academicsRouter.get('/classes', read, async (req, res) => {
  const items = await SchoolClass.find({ schoolId: req.schoolId }).sort({ numericLevel: 1, name: 1 }).lean();
  res.json({ items });
});

academicsRouter.post('/classes', write, validate(classSchema), async (req, res) => {
  const cls = await SchoolClass.create({ ...req.input, schoolId: req.schoolId });
  res.status(201).json({ class: cls });
});

academicsRouter.delete('/classes/:id', write, async (req, res) => {
  const doc = await loadTenantDoc(SchoolClass, req.params.id, req.schoolId, 'Class');
  await SchoolClass.deleteOne({ _id: doc._id, schoolId: req.schoolId });
  res.json({ deleted: true });
});

// Sections
academicsRouter.get('/sections', read, async (req, res) => {
  const filter = { schoolId: req.schoolId };
  if (req.query.classId) filter.classId = req.query.classId;
  const items = await Section.find(filter)
    .populate({ path: 'classId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'classTeacherId', select: 'name employeeCode', match: { schoolId: req.schoolId } })
    .sort({ name: 1 })
    .lean();
  res.json({ items });
});

academicsRouter.post('/sections', write, validate(sectionSchema), async (req, res) => {
  await Promise.all([
    ensureSameSchool(SchoolClass, req.input.classId, req.schoolId, 'Class'),
    ensureSameSchool(Staff, req.input.classTeacherId, req.schoolId, 'Class teacher'),
  ]);
  const section = await Section.create({ ...req.input, schoolId: req.schoolId });
  res.status(201).json({ section });
});

academicsRouter.delete('/sections/:id', write, async (req, res) => {
  const doc = await loadTenantDoc(Section, req.params.id, req.schoolId, 'Section');
  await Section.deleteOne({ _id: doc._id, schoolId: req.schoolId });
  res.json({ deleted: true });
});

// Subjects
academicsRouter.get('/subjects', read, async (req, res) => {
  const items = await Subject.find({ schoolId: req.schoolId })
    .populate({ path: 'departmentId', select: 'name', match: { schoolId: req.schoolId } })
    .sort({ name: 1 })
    .lean();
  res.json({ items });
});

academicsRouter.post('/subjects', write, validate(subjectSchema), async (req, res) => {
  await ensureSameSchool(Department, req.input.departmentId, req.schoolId, 'Department');
  const subject = await Subject.create({ ...req.input, schoolId: req.schoolId });
  res.status(201).json({ subject });
});

academicsRouter.delete('/subjects/:id', write, async (req, res) => {
  const doc = await loadTenantDoc(Subject, req.params.id, req.schoolId, 'Subject');
  await Subject.deleteOne({ _id: doc._id, schoolId: req.schoolId });
  res.json({ deleted: true });
});

// Timetables
academicsRouter.get('/timetables', read, async (req, res) => {
  const filter = { schoolId: req.schoolId };
  if (req.query.classId) filter.classId = req.query.classId;
  if (req.query.sectionId) filter.sectionId = req.query.sectionId;
  const items = await Timetable.find(filter)
    .populate({ path: 'classId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'sectionId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'periods.subjectId', select: 'name code', match: { schoolId: req.schoolId } })
    .populate({ path: 'periods.teacherId', select: 'name', match: { schoolId: req.schoolId } })
    .lean();
  res.json({ items });
});

academicsRouter.put('/timetables', write, validate(timetableSchema), async (req, res) => {
  await Promise.all([
    ensureSameSchool(AcademicSession, req.input.sessionId, req.schoolId, 'Academic session'),
    ensureSameSchool(SchoolClass, req.input.classId, req.schoolId, 'Class'),
    ensureSameSchool(Section, req.input.sectionId, req.schoolId, 'Section'),
    ...req.input.periods.map((p) => ensureSameSchool(Subject, p.subjectId, req.schoolId, 'Subject')),
    ...req.input.periods.map((p) => ensureSameSchool(Staff, p.teacherId, req.schoolId, 'Teacher')),
  ]);
  const timetable = await Timetable.findOneAndUpdate(
    { schoolId: req.schoolId, classId: req.input.classId, sectionId: req.input.sectionId, dayOfWeek: req.input.dayOfWeek },
    { $set: { ...req.input, schoolId: req.schoolId } },
    { upsert: true, returnDocument: 'after' }
  );
  res.json({ timetable });
});

// Examinations & Results
academicsRouter.get('/examinations', read, async (req, res) => {
  const items = await Examination.find({ schoolId: req.schoolId })
    .populate({ path: 'sessionId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'schedules.classId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'schedules.subjectId', select: 'name', match: { schoolId: req.schoolId } })
    .sort({ startDate: -1 })
    .lean();
  res.json({ items });
});

academicsRouter.post('/examinations', write, validate(examinationSchema), async (req, res) => {
  await ensureSameSchool(AcademicSession, req.input.sessionId, req.schoolId, 'Academic session');
  if (req.input.schedules?.length) {
    await Promise.all(req.input.schedules.flatMap((s) => [
      ensureSameSchool(SchoolClass, s.classId, req.schoolId, 'Schedule class'),
      ensureSameSchool(Subject, s.subjectId, req.schoolId, 'Schedule subject'),
    ]));
  }
  const examination = await Examination.create({ ...req.input, schoolId: req.schoolId });
  await audit(req, 'academics.exam_created', { schoolId: req.schoolId, targetType: 'Examination', targetId: examination._id });
  res.status(201).json({ examination });
});

academicsRouter.get('/results', read, async (req, res) => {
  const filter = { schoolId: req.schoolId };
  if (req.query.examinationId) filter.examinationId = req.query.examinationId;
  if (req.query.studentId) filter.studentId = req.query.studentId;
  if (req.query.classId) filter.classId = req.query.classId;
  const items = await ExamResult.find(filter)
    .populate({ path: 'examinationId', select: 'name type', match: { schoolId: req.schoolId } })
    .populate({ path: 'studentId', select: 'fullName studentCode rollNumber', match: { schoolId: req.schoolId } })
    .populate({ path: 'classId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'subjectId', select: 'name', match: { schoolId: req.schoolId } })
    .sort({ createdAt: -1 })
    .limit(500)
    .lean();
  res.json({ items });
});

academicsRouter.post('/results', write, validate(examResultSchema), async (req, res) => {
  await Promise.all([
    ensureSameSchool(Examination, req.input.examinationId, req.schoolId, 'Examination'),
    ensureSameSchool(Student, req.input.studentId, req.schoolId, 'Student'),
    ensureSameSchool(SchoolClass, req.input.classId, req.schoolId, 'Class'),
    ensureSameSchool(Section, req.input.sectionId, req.schoolId, 'Section'),
    ensureSameSchool(Subject, req.input.subjectId, req.schoolId, 'Subject'),
  ]);
  const pct = (req.input.marksObtained / req.input.maxMarks) * 100;
  const autoGrade = pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B' : pct >= 60 ? 'C' : pct >= 33 ? 'D' : 'F';
  const result = await ExamResult.findOneAndUpdate(
    {
      schoolId: req.schoolId,
      examinationId: req.input.examinationId,
      studentId: req.input.studentId,
      subjectId: req.input.subjectId,
    },
    { $set: { ...req.input, grade: req.input.grade || autoGrade, schoolId: req.schoolId } },
    { upsert: true, returnDocument: 'after' }
  );
  res.status(201).json({ result });
});

// Homework
academicsRouter.get('/homework', read, async (req, res) => {
  const filter = { schoolId: req.schoolId };
  if (req.query.classId) filter.classId = req.query.classId;
  const items = await Homework.find(filter)
    .populate({ path: 'classId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'sectionId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'subjectId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'teacherId', select: 'name', match: { schoolId: req.schoolId } })
    .sort({ dueDate: -1 })
    .limit(100)
    .lean();
  res.json({ items });
});

academicsRouter.post('/homework', write, validate(homeworkSchema), async (req, res) => {
  await Promise.all([
    ensureSameSchool(AcademicSession, req.input.sessionId, req.schoolId, 'Academic session'),
    ensureSameSchool(SchoolClass, req.input.classId, req.schoolId, 'Class'),
    ensureSameSchool(Section, req.input.sectionId, req.schoolId, 'Section'),
    ensureSameSchool(Subject, req.input.subjectId, req.schoolId, 'Subject'),
    ensureSameSchool(Staff, req.input.teacherId, req.schoolId, 'Teacher'),
  ]);
  const homework = await Homework.create({ ...req.input, schoolId: req.schoolId });
  res.status(201).json({ homework });
});

academicsRouter.delete('/homework/:id', write, async (req, res) => {
  const doc = await loadTenantDoc(Homework, req.params.id, req.schoolId, 'Homework');
  await Homework.deleteOne({ _id: doc._id, schoolId: req.schoolId });
  res.json({ deleted: true });
});

// Academic calendar & holidays
academicsRouter.get('/events', read, async (req, res) => {
  const items = await AcademicEvent.find({ schoolId: req.schoolId }).sort({ startDate: 1 }).limit(100).lean();
  res.json({ items });
});

academicsRouter.post('/events', write, validate(academicEventSchema), async (req, res) => {
  await ensureSameSchool(AcademicSession, req.input.sessionId, req.schoolId, 'Academic session');
  const event = await AcademicEvent.create({ ...req.input, schoolId: req.schoolId });
  res.status(201).json({ event });
});

academicsRouter.delete('/events/:id', write, async (req, res) => {
  const doc = await loadTenantDoc(AcademicEvent, req.params.id, req.schoolId, 'Event');
  await AcademicEvent.deleteOne({ _id: doc._id, schoolId: req.schoolId });
  res.json({ deleted: true });
});

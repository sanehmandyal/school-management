import '../setupEnv.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

const uri = process.env.MONGODB_TEST_URI;
if (!uri) throw new Error('Set MONGODB_TEST_URI to run the integration tests');
if (!new URL(uri).pathname.endsWith('_test')) throw new Error('The test database name must end in _test');

const { createApp } = await import('../../src/app.js');
const { connectDatabase, syncRoles } = await import('../../src/config/db.js');
const { User, Student, Staff, SchoolClass, Attendance } = await import('../../src/models/index.js');
const { hashPassword } = await import('../../src/utils/security.js');

const app = createApp();
const PASS = 'Phase2-test-pass-2026';
const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const login = (email, password) => request(app).post('/api/auth/login').send({ email, password });

async function activate(email, temporary) {
  const first = await login(email, temporary);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const changed = await request(app).post('/api/auth/change-password').set(bearer(first.body.accessToken))
    .send({ currentPassword: temporary, newPassword: PASS });
  assert.equal(changed.status, 200, JSON.stringify(changed.body));
  return changed.body.accessToken;
}

test.before(async () => {
  await connectDatabase(uri);
  await mongoose.connection.dropDatabase();
  for (const model of Object.values(mongoose.models)) {
    await model.createCollection();
    await model.createIndexes();
  }
  await syncRoles();
  await User.create({ name: 'Root', email: 'root2@example.com', role: 'super_admin', mustChangePassword: false, passwordHash: await hashPassword(PASS) });
});
test.after(() => mongoose.disconnect());

test('Phase 2 flows: academics, staff, students, attendance & tenant isolation', async (t) => {
  const root = (await login('root2@example.com', PASS)).body.accessToken;
  const createSchool = (name, email) => request(app).post('/api/platform/schools').set(bearer(root))
    .send({ school: { name }, principal: { name: `${name} Principal`, email } });

  const a = (await createSchool('Oakridge Academy', 'oak@example.com')).body;
  const b = (await createSchool('Pinewood High', 'pine@example.com')).body;
  const tokenA = await activate('oak@example.com', a.temporaryPassword);
  const tokenB = await activate('pine@example.com', b.temporaryPassword);

  let classA; let classB; let sectionA; let subjectA; let deptA; let staffA; let studentA; let examA;

  await t.test('academics setup and cross-school reference rejection', async () => {
    const sess = await request(app).post('/api/school/academics/sessions').set(bearer(tokenA))
      .send({ name: '2026-27', startDate: '2026-04-01', endDate: '2027-03-31', isCurrent: true });
    assert.equal(sess.status, 201);

    deptA = (await request(app).post('/api/school/academics/departments').set(bearer(tokenA))
      .send({ name: 'Mathematics', code: 'MATH' })).body.department;

    classA = (await request(app).post('/api/school/academics/classes').set(bearer(tokenA))
      .send({ name: 'Grade 10', numericLevel: 10 })).body.class;
    classB = (await request(app).post('/api/school/academics/classes').set(bearer(tokenB))
      .send({ name: 'Grade 10', numericLevel: 10 })).body.class;

    // Cross-school reference must fail with 400 INVALID_REFERENCE
    const crossSection = await request(app).post('/api/school/academics/sections').set(bearer(tokenA))
      .send({ classId: classB._id, name: 'A' });
    assert.equal(crossSection.status, 400);

    sectionA = (await request(app).post('/api/school/academics/sections').set(bearer(tokenA))
      .send({ classId: classA._id, name: 'A', capacity: 35 })).body.section;

    subjectA = (await request(app).post('/api/school/academics/subjects').set(bearer(tokenA))
      .send({ name: 'Algebra', code: 'ALG10', departmentId: deptA._id })).body.subject;
    assert.ok(subjectA._id);
  });

  await t.test('staff, leaves, payroll and RBAC enforcement', async () => {
    const res = await request(app).post('/api/school/staff').set(bearer(tokenA))
      .send({ name: 'Anita Rao', category: 'teaching', designation: 'Senior Teacher', departmentId: deptA._id, salary: { basic: 40000, allowances: 5000, deductions: 2000 } });
    assert.equal(res.status, 201);
    staffA = res.body.staff;
    assert.match(staffA.employeeCode, /^EMP-\d{4}$/);

    // School B cannot view School A staff
    const bView = await request(app).get(`/api/school/staff/${staffA._id}`).set(bearer(tokenB));
    assert.equal(bView.status, 404);

    // Leave request & approval
    const leave = await request(app).post('/api/school/staff/leaves').set(bearer(tokenA))
      .send({ staffId: staffA._id, leaveType: 'casual', startDate: '2026-05-10', endDate: '2026-05-11', reason: 'Family event' });
    assert.equal(leave.status, 201);
    const approved = await request(app).patch(`/api/school/staff/leaves/${leave.body.leave._id}`).set(bearer(tokenA))
      .send({ status: 'approved' });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.leave.status, 'approved');

    // Payroll
    const pay = await request(app).post('/api/school/staff/payroll').set(bearer(tokenA))
      .send({ staffId: staffA._id, month: '2026-05', basic: 40000, allowances: 5000, deductions: 2000 });
    assert.equal(pay.status, 201);
    assert.equal(pay.body.record.netPaid, 43000);

    // Teacher role cannot create staff
    const teacherAcc = await request(app).post('/api/school/users').set(bearer(tokenA))
      .send({ name: 'Teacher User', email: 't.oak@example.com', role: 'teacher' });
    const teacherToken = await activate('t.oak@example.com', teacherAcc.body.temporaryPassword);
    const denied = await request(app).post('/api/school/staff').set(bearer(teacherToken))
      .send({ name: 'Blocked', category: 'teaching' });
    assert.equal(denied.status, 403);
  });

  await t.test('students CRUD, promote, transfer, export and isolation', async () => {
    const created = await request(app).post('/api/school/students').set(bearer(tokenA))
      .send({ admissionNumber: 'ADM-101', fullName: 'Rohan Sharma', classId: classA._id, sectionId: sectionA._id, rollNumber: '12' });
    assert.equal(created.status, 201);
    studentA = created.body.student;
    assert.match(studentA.studentCode, /^STU-\d{4}-\d{4}$/);

    // Cross-school student access blocked
    assert.equal((await request(app).get(`/api/school/students/${studentA._id}`).set(bearer(tokenB))).status, 404);
    assert.equal((await request(app).post('/api/school/students').set(bearer(tokenA))
      .send({ admissionNumber: 'ADM-102', fullName: 'Bad Ref', classId: classB._id })).status, 400);

    // Export CSV
    const csv = await request(app).get('/api/school/students/export').set(bearer(tokenA));
    assert.equal(csv.status, 200);
    assert.ok(csv.text.includes('Rohan Sharma'));

    // Promote
    const class11 = (await request(app).post('/api/school/academics/classes').set(bearer(tokenA))
      .send({ name: 'Grade 11', numericLevel: 11 })).body.class;
    const promo = await request(app).post('/api/school/students/promote').set(bearer(tokenA))
      .send({ studentIds: [studentA._id], targetClassId: class11._id });
    assert.equal(promo.status, 200);
    assert.equal(promo.body.promotedCount, 1);
  });

  await t.test('attendance, exams and dynamic dashboard', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const attStu = await request(app).post('/api/school/attendance/students').set(bearer(tokenA))
      .send({ date: today, classId: classA._id, records: [{ studentId: studentA._id, status: 'present' }] });
    assert.equal(attStu.status, 200);

    const attStaff = await request(app).post('/api/school/attendance/staff').set(bearer(tokenA))
      .send({ date: today, records: [{ staffId: staffA._id, status: 'present', checkIn: '08:30' }] });
    assert.equal(attStaff.status, 200);

    examA = (await request(app).post('/api/school/academics/examinations').set(bearer(tokenA))
      .send({ name: 'Midterm 2026', type: 'midterm', startDate: '2026-12-20', endDate: '2026-12-28' })).body.examination;
    const res = await request(app).post('/api/school/academics/results').set(bearer(tokenA))
      .send({ examinationId: examA._id, studentId: studentA._id, classId: classA._id, subjectId: subjectA._id, marksObtained: 92, maxMarks: 100 });
    assert.equal(res.status, 201);
    assert.equal(res.body.result.grade, 'A+');

    const dashA = await request(app).get('/api/school/dashboard').set(bearer(tokenA));
    assert.equal(dashA.status, 200);
    assert.equal(dashA.body.totalStudents, 1);
    assert.equal(dashA.body.totalTeachingStaff, 1);
    assert.equal(dashA.body.studentAttendanceToday.present, 1);
    assert.equal(dashA.body.staffAttendanceToday.present, 1);

    const dashB = await request(app).get('/api/school/dashboard').set(bearer(tokenB));
    assert.equal(dashB.body.totalStudents, 0);

    // TenantGuard refuses unscoped queries on Phase 2 models
    await assert.rejects(() => Student.find({}), /Tenant scope missing/);
    await assert.rejects(() => Staff.findOne({}), /Tenant scope missing/);
    await assert.rejects(() => SchoolClass.countDocuments({}), /Tenant scope missing/);
    await assert.rejects(() => Attendance.find({}), /Tenant scope missing/);
  });
});

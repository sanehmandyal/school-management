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
const { User, Announcement, Notification, StudentLeaveRequest, Document } = await import('../../src/models/index.js');
const { hashPassword } = await import('../../src/utils/security.js');

const app = createApp();
const PASS = 'Phase5-test-pass-2026';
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
  await User.create({ name: 'Root', email: 'root5@example.com', role: 'super_admin', mustChangePassword: false, passwordHash: await hashPassword(PASS) });
});
test.after(() => mongoose.disconnect());

test('Phase 5 flows: parent/student portals, communication, documents & PDF/Excel reports', async (t) => {
  const root = (await login('root5@example.com', PASS)).body.accessToken;
  const createSchool = (name, email) => request(app).post('/api/platform/schools').set(bearer(root))
    .send({ school: { name }, principal: { name: `${name} Principal`, email } });

  const a = (await createSchool('Crestview School', 'crest@example.com')).body;
  const tokenA = await activate('crest@example.com', a.temporaryPassword);

  const s1 = (await request(app).post('/api/school/students').set(bearer(tokenA))
    .send({ admissionNumber: 'C-01', fullName: 'Diya Kapoor' })).body.student;
  const s2 = (await request(app).post('/api/school/students').set(bearer(tokenA))
    .send({ admissionNumber: 'C-02', fullName: 'Arjun Mehta' })).body.student;

  await t.test('parent portal restricts access to linked children only', async () => {
    const parentAcc = await request(app).post('/api/school/users').set(bearer(tokenA))
      .send({ name: 'Parent Kapoor', email: 'parent@example.com', role: 'parent', linkedStudentIds: [s1._id] });
    assert.equal(parentAcc.status, 201);
    const parentToken = await activate('parent@example.com', parentAcc.body.temporaryPassword);

    const children = await request(app).get('/api/school/portal/children').set(bearer(parentToken));
    assert.equal(children.status, 200);
    assert.equal(children.body.children.length, 1);

    const okOverview = await request(app).get(`/api/school/portal/children/${s1._id}/overview`).set(bearer(parentToken));
    assert.equal(okOverview.status, 200);
    assert.equal(okOverview.body.student.fullName, 'Diya Kapoor');

    // Unlinked child must be forbidden
    const forbiddenChild = await request(app).get(`/api/school/portal/children/${s2._id}/overview`).set(bearer(parentToken));
    assert.equal(forbiddenChild.status, 403);

    // Parent cannot access admin student list
    assert.equal((await request(app).get('/api/school/students').set(bearer(parentToken))).status, 403);

    // Submit leave application
    const leave = await request(app).post(`/api/school/portal/children/${s1._id}/leave`).set(bearer(parentToken))
      .send({ startDate: '2026-12-22', endDate: '2026-12-23', reason: 'Medical checkup' });
    assert.equal(leave.status, 201);

    const reviewed = await request(app).patch(`/api/school/communication/student-leaves/${leave.body.leave._id}`).set(bearer(tokenA))
      .send({ status: 'approved' });
    assert.equal(reviewed.status, 200);
    assert.equal(reviewed.body.leave.status, 'approved');
  });

  await t.test('student portal returns own profile only', async () => {
    const stuAcc = await request(app).post('/api/school/users').set(bearer(tokenA))
      .send({ name: 'Diya Kapoor', email: 'diya@example.com', role: 'student', studentId: s1._id });
    assert.equal(stuAcc.status, 201);
    const stuToken = await activate('diya@example.com', stuAcc.body.temporaryPassword);

    const me = await request(app).get('/api/school/portal/me').set(bearer(stuToken));
    assert.equal(me.status, 200);
    assert.equal(me.body.student.studentCode, s1.studentCode);
    assert.equal((await request(app).get('/api/school/portal/children').set(bearer(stuToken))).status, 403);
  });

  await t.test('announcements, notifications, documents & PDF/Excel reports', async () => {
    const ann = await request(app).post('/api/school/communication/announcements').set(bearer(tokenA))
      .send({ title: 'Winter Break', message: 'School closed Dec 25 - Jan 2', audience: 'all', priority: 'important' });
    assert.equal(ann.status, 201);

    const notif = await request(app).post('/api/school/communication/notifications').set(bearer(tokenA))
      .send({ channel: 'email', type: 'fee_reminder', title: 'Fee Due', message: 'Term 2 due soon' });
    assert.equal(notif.status, 201);
    assert.equal(notif.body.notification.status, 'queued');

    const doc = await request(app).post('/api/school/documents').set(bearer(tokenA))
      .send({ title: 'CBSE Affiliation', category: 'school_certificate', fileName: 'cbse.pdf', storageUrl: 'https://example.com/cbse.pdf', visibility: 'admin_only' });
    assert.equal(doc.status, 201);

    // Teacher cannot see admin_only document
    const tAcc = await request(app).post('/api/school/users').set(bearer(tokenA))
      .send({ name: 'T Crest', email: 't.crest@example.com', role: 'teacher' });
    const tToken = await activate('t.crest@example.com', tAcc.body.temporaryPassword);
    const tDocs = await request(app).get('/api/school/documents').set(bearer(tToken));
    assert.equal(tDocs.body.items.length, 0);

    // Reports: JSON, PDF, XLSX
    const jsonRep = await request(app).get('/api/school/reports?type=students&format=json').set(bearer(tokenA));
    assert.equal(jsonRep.status, 200);
    assert.equal(jsonRep.body.rows.length, 2);

    const pdfRep = await request(app).get('/api/school/reports?type=students&format=pdf').set(bearer(tokenA));
    assert.equal(pdfRep.status, 200);
    assert.match(pdfRep.headers['content-type'], /application\/pdf/);

    const xlsxRep = await request(app).get('/api/school/reports?type=students&format=xlsx').set(bearer(tokenA));
    assert.equal(xlsxRep.status, 200);
    assert.match(xlsxRep.headers['content-type'], /spreadsheetml\.sheet/);

    await assert.rejects(() => Announcement.find({}), /Tenant scope missing/);
    await assert.rejects(() => Notification.find({}), /Tenant scope missing/);
    await assert.rejects(() => StudentLeaveRequest.find({}), /Tenant scope missing/);
    await assert.rejects(() => Document.find({}), /Tenant scope missing/);
  });
});

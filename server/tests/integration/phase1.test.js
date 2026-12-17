// End-to-end against a real MongoDB replica set (or Atlas).
//   MONGODB_TEST_URI="mongodb://127.0.0.1:27017/schoolos_test?replicaSet=rs0" npm run test:integration
// The database is DROPPED at the start, so its name must end in "_test".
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
const { User, School } = await import('../../src/models/index.js');
const { hashPassword } = await import('../../src/utils/security.js');

const app = createApp();
const NEW_PASSWORD = 'Brand-new-pass-2026';
const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const login = (email, password, agent = request(app)) => agent.post('/api/auth/login').send({ email, password });

async function activate(email, temporary) {
  const first = await login(email, temporary);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const changed = await request(app).post('/api/auth/change-password').set(bearer(first.body.accessToken))
    .send({ currentPassword: temporary, newPassword: NEW_PASSWORD });
  assert.equal(changed.status, 200, JSON.stringify(changed.body));
  return changed.body.accessToken;
}

test.before(async () => {
  await connectDatabase(uri);
  await mongoose.connection.dropDatabase();
  // The drop removed the indexes that connectDatabase built, so build them again.
  for (const model of Object.values(mongoose.models)) {
    await model.createCollection();
    await model.createIndexes();
  }
  await syncRoles();
  await User.create({ name: 'Root', email: 'root@example.com', role: 'super_admin', mustChangePassword: false, passwordHash: await hashPassword(NEW_PASSWORD) });
});
test.after(() => mongoose.disconnect());

test('Phase 1 flows', async (t) => {
  const root = (await login('root@example.com', NEW_PASSWORD)).body.accessToken;
  const createSchool = (name, email) => request(app).post('/api/platform/schools').set(bearer(root))
    .send({ school: { name }, principal: { name: `${name} Principal`, email } });

  let a; let b; let tokenA; let tokenB; let teacherB;

  await t.test('schools get unique IDs and isolated principals', async () => {
    a = (await createSchool('Alpha School', 'a@example.com')).body;
    b = (await createSchool('Beta School', 'b@example.com')).body;
    assert.match(a.school.schoolCode, /^SCH-\d{4}-\d{6}$/);
    assert.notEqual(a.school.schoolCode, b.school.schoolCode);
    tokenA = await activate('a@example.com', a.temporaryPassword);
    tokenB = await activate('b@example.com', b.temporaryPassword);
  });

  await t.test('a duplicate principal email leaves no orphan school', async () => {
    const before = await School.countDocuments();
    assert.equal((await createSchool('Copy School', 'a@example.com')).status, 409);
    assert.equal(await School.countDocuments(), before);
  });

  await t.test('one school cannot see or change another', async () => {
    teacherB = (await request(app).post('/api/school/users').set(bearer(tokenB))
      .send({ name: 'Beta Teacher', email: 'tb@example.com', role: 'teacher' })).body.user;
    const list = await request(app).get('/api/school/users').set(bearer(tokenA));
    assert.equal(list.body.total, 1);
    const patch = await request(app).patch(`/api/school/users/${teacherB._id}`).set(bearer(tokenA)).send({ isActive: false });
    assert.equal(patch.status, 404);
    const reset = await request(app).post(`/api/school/users/${teacherB._id}/reset-password`).set(bearer(tokenA));
    assert.equal(reset.status, 404);
    const logs = await request(app).get('/api/school/audit-logs?limit=100').set(bearer(tokenA));
    assert.ok(logs.body.items.every((l) => l.schoolId === a.school._id));
    const dash = await request(app).get('/api/school/dashboard').set(bearer(tokenA));
    assert.equal(dash.body.totalUsers, 1);
  });

  await t.test('profile edits persist and stay in their school', async () => {
    const res = await request(app).patch('/api/school/profile').set(bearer(tokenA)).send({ phone: '+91 98201 44550', establishedYear: 1999 });
    assert.equal(res.status, 200);
    assert.equal((await School.findById(a.school._id)).establishedYear, 1999);
    assert.equal((await School.findById(b.school._id)).establishedYear, undefined);
  });

  await t.test('self-registration needs approval before sign-in', async () => {
    const res = await request(app).post('/api/public/registrations').send({
      school: { name: 'Gamma School', phone: '+91 98201 44556' },
      principal: { name: 'G Head', email: 'g@example.com', phone: '+91 98201 44557' },
    });
    assert.equal(res.status, 202);
    const gamma = await School.findOne({ name: 'Gamma School' });
    assert.equal(gamma.status, 'pending');
    const approved = await request(app).post(`/api/platform/schools/${gamma.id}/approve`).set(bearer(root)).send({});
    assert.equal(approved.status, 200);
    await activate('g@example.com', approved.body.credentials.temporaryPassword);
    const again = await request(app).post(`/api/platform/schools/${gamma.id}/approve`).set(bearer(root)).send({});
    assert.equal(again.status, 409);
  });

  await t.test('suspension takes effect immediately', async () => {
    await request(app).post(`/api/platform/schools/${b.school._id}/suspend`).set(bearer(root)).send({ reason: 'Unpaid' });
    assert.notEqual((await request(app).get('/api/school/dashboard').set(bearer(tokenB))).status, 200);
    assert.equal((await login('b@example.com', NEW_PASSWORD)).status, 403);
    await request(app).post(`/api/platform/schools/${b.school._id}/activate`).set(bearer(root)).send({});
    assert.equal((await login('b@example.com', NEW_PASSWORD)).status, 200);
  });

  await t.test('refresh tokens rotate and a late replay revokes the session', async () => {
    const res = await login('a@example.com', NEW_PASSWORD);
    const oldCookie = res.headers['set-cookie'][0].split(';')[0];
    const refresh = (cookie) => request(app).post('/api/auth/refresh').set('X-Requested-With', 'schoolos').set('Cookie', cookie);
    const next = await refresh(oldCookie);
    assert.equal(next.status, 200);
    assert.equal((await refresh(oldCookie)).body.error.code, 'REFRESH_RACE');
    await mongoose.model('Session').updateMany({ rotatedAt: { $ne: null } }, { rotatedAt: new Date(Date.now() - 60_000) });
    assert.equal((await refresh(oldCookie)).status, 401);
    assert.equal((await request(app).get('/api/auth/me').set(bearer(next.body.accessToken))).status, 401);
  });

  await t.test('five wrong passwords lock the account', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await login('a@example.com', 'wrong-password-1')).status, 401);
    assert.equal((await login('a@example.com', NEW_PASSWORD)).status, 401);
  });
});

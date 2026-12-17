// Real Express app and middleware, with model methods STUBBED. These check request
// handling and authorisation decisions, not persistence (see tests/integration).
import '../setupEnv.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

const { createApp } = await import('../../src/app.js');
const { User, School, Session, Role } = await import('../../src/models/index.js');
const { signAccessToken } = await import('../../src/utils/security.js');
const { ROLES } = await import('../../src/constants/rbac.js');

const app = createApp();
const ownSchool = new mongoose.Types.ObjectId();
const otherSchool = new mongoose.Types.ObjectId();

// A thenable that behaves enough like a Mongoose query.
const query = (value) => {
  const q = { then: (ok, fail) => Promise.resolve(value).then(ok, fail) };
  for (const m of ['setOptions', 'select', 'sort', 'skip', 'limit', 'lean', 'session']) q[m] = () => q;
  return q;
};

function signInAs(t, { role = 'principal', status = 'active', mustChangePassword = false, live = true } = {}) {
  const user = { _id: new mongoose.Types.ObjectId(), role, schoolId: role === 'super_admin' ? null : ownSchool, isActive: true, mustChangePassword, name: 'Test' };
  const seen = [];
  t.mock.method(User, 'findOne', (filter) => query(filter._id && String(filter._id) === String(user._id) ? user : null));
  t.mock.method(Session, 'exists', () => query(live ? { _id: 1 } : null));
  t.mock.method(School, 'findById', () => query({ _id: ownSchool, status }));
  t.mock.method(Role, 'findOne', ({ key }) => query(ROLES[key]));
  t.mock.method(User, 'find', (filter) => { seen.push(filter); return query([]); });
  t.mock.method(User, 'countDocuments', () => query(0));
  const auth = { Authorization: `Bearer ${signAccessToken({ userId: user._id, family: 'f' })}` };
  return { auth, seen };
}

test('protected routes require a token', async () => {
  for (const url of ['/api/school/users', '/api/platform/schools', '/api/auth/me']) {
    assert.equal((await request(app).get(url)).status, 401, url);
  }
});

test('refresh and logout require the CSRF header', async () => {
  assert.equal((await request(app).post('/api/auth/refresh')).status, 403);
  assert.equal((await request(app).post('/api/auth/logout')).status, 403);
});

test('invalid registration is rejected with field errors', async () => {
  const res = await request(app).post('/api/public/registrations').send({ school: { name: 'A' }, principal: {} });
  assert.equal(res.status, 422);
  assert.ok(res.body.error.details.length >= 2);
});

test('user list is scoped to the signed-in school', async (t) => {
  const { auth, seen } = signInAs(t);
  const res = await request(app).get('/api/school/users').set(auth);
  assert.equal(res.status, 200);
  assert.equal(String(seen[0].schoolId), String(ownSchool));
});

test('a client-supplied schoolId is refused', async (t) => {
  const { auth, seen } = signInAs(t);
  const res = await request(app).get(`/api/school/users?schoolId=${otherSchool}`).set(auth);
  assert.equal(res.status, 422);
  assert.equal(seen.length, 0);
});

test('school users cannot reach platform routes', async (t) => {
  const { auth } = signInAs(t);
  assert.equal((await request(app).get('/api/platform/schools').set(auth)).status, 403);
});

test('super admin cannot use tenant routes', async (t) => {
  const { auth } = signInAs(t, { role: 'super_admin' });
  assert.equal((await request(app).get('/api/school/users').set(auth)).status, 403);
});

test('a teacher cannot list or create users', async (t) => {
  const { auth } = signInAs(t, { role: 'teacher' });
  assert.equal((await request(app).get('/api/school/users').set(auth)).status, 403);
  assert.equal((await request(app).post('/api/school/users').set(auth).send({ name: 'Ab', email: 'a@b.co', role: 'teacher' })).status, 403);
});

test('a school administrator cannot create a vice principal', async (t) => {
  const { auth } = signInAs(t, { role: 'school_admin' });
  const res = await request(app).post('/api/school/users').set(auth).send({ name: 'Ab', email: 'a@b.co', role: 'vice_principal' });
  assert.equal(res.status, 403);
});

test('suspended school, temporary password and revoked session are blocked', async (t) => {
  await t.test('suspended', async (s) => {
    const { auth } = signInAs(s, { status: 'suspended' });
    const res = await request(app).get('/api/school/users').set(auth);
    assert.equal(res.body.error.code, 'SCHOOL_BLOCKED');
  });
  await t.test('temporary password', async (s) => {
    const { auth } = signInAs(s, { mustChangePassword: true });
    const res = await request(app).get('/api/school/users').set(auth);
    assert.equal(res.body.error.code, 'PASSWORD_CHANGE_REQUIRED');
  });
  await t.test('revoked session', async (s) => {
    const { auth } = signInAs(s, { live: false });
    assert.equal((await request(app).get('/api/school/users').set(auth)).status, 401);
  });
});

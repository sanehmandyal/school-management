// Pure rules and the tenant guard. No database needed.
import '../setupEnv.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const { canManageRole, ROLES, PERMISSIONS, ASSIGNABLE_ROLES } = await import('../../src/constants/rbac.js');
const { TRANSITIONS } = await import('../../src/constants/schoolStatus.js');
const v = await import('../../src/validators.js');
const { temporaryPassword, signAccessToken, verifyAccessToken } = await import('../../src/utils/security.js');
const { User, AuditLog } = await import('../../src/models/index.js');
const vr = await import('../../src/utils/validationRules.js');

test('nobody can manage an equal or higher role', () => {
  assert.equal(canManageRole('school_admin', 'principal'), false);
  assert.equal(canManageRole('school_admin', 'vice_principal'), false);
  assert.equal(canManageRole('school_admin', 'school_admin'), false);
  assert.equal(canManageRole('principal', 'super_admin'), false);
  assert.equal(canManageRole('principal', 'teacher'), true);
  assert.ok(!ASSIGNABLE_ROLES.includes('super_admin') && !ASSIGNABLE_ROLES.includes('principal'));
});

test('all 13 roles exist and hold only permissions of their own scope', () => {
  assert.equal(Object.keys(ROLES).length, 13);
  for (const [key, role] of Object.entries(ROLES)) {
    for (const p of role.permissions) {
      assert.ok(PERMISSIONS[p], `${key}: unknown ${p}`);
      assert.ok(p.startsWith(`${role.scope}:`), `${key} has ${p}`);
    }
  }
});

test('a rejected school cannot be activated', () => {
  assert.ok(!TRANSITIONS.activate.from.includes('rejected'));
  assert.ok(!TRANSITIONS.activate.from.includes('pending'));
});

test('clients cannot inject tenant, role or status fields', () => {
  assert.equal(v.newUserSchema.safeParse({ name: 'Ab', email: 'a@b.co', role: 'teacher', schoolId: 'x' }).success, false);
  assert.equal(v.newUserSchema.safeParse({ name: 'Ab', email: 'a@b.co', role: 'principal' }).success, false);
  assert.equal(v.profileSchema.safeParse({ status: 'active' }).success, false);
  assert.equal(v.profileSchema.safeParse({ schoolCode: 'SCH-1' }).success, false);
});

test('operator objects are rejected at login', () => {
  assert.equal(v.loginSchema.safeParse({ email: { $ne: null }, password: 'x' }).success, false);
});

test('temporary passwords satisfy the password policy', () => {
  for (let i = 0; i < 100; i++) assert.equal(v.password.safeParse(temporaryPassword()).success, true);
});

test('access tokens verify and reject tampering', () => {
  const token = signAccessToken({ userId: 'u1', family: 'f1' });
  assert.equal(verifyAccessToken(token).sub, 'u1');
  assert.throws(() => verifyAccessToken(`${token.slice(0, -4)}AAAA`));
});

test('tenant guard refuses unscoped queries', async () => {
  const id = new mongoose.Types.ObjectId();
  await assert.rejects(User.find().exec(), /Tenant scope missing/);
  await assert.rejects(User.findOne({ _id: id }).exec(), /Tenant scope missing/);
  await assert.rejects(User.updateMany({}, { isActive: false }).exec(), /Tenant scope missing/);
  await assert.rejects(AuditLog.countDocuments().exec(), /Tenant scope missing/);
  await assert.rejects(User.aggregate([{ $group: { _id: '$role' } }]).exec(), /Tenant scope missing/);
});

test('fake phone numbers, disposable emails, fake names, unsafe URLs and honeypot are rejected', () => {
  for (const bad of ['9999999999', '0000000000', '1234567890', '9876543210', '1212121212', '12345', '-------']) {
    assert.equal(vr.strictPhone.safeParse(bad).success, false, `should reject ${bad}`);
  }
  const okPhone = vr.strictPhone.safeParse('+91 98201-44556');
  assert.equal(okPhone.success, true);
  assert.equal(okPhone.data, '+919820144556');

  assert.equal(vr.realEmail.safeParse('spam@mailinator.com').success, false);
  assert.equal(vr.realEmail.safeParse('principal@oakridge.edu').success, true);

  for (const badName of ['test', 'fake', 'dummy', '12345', 'aaaa']) {
    assert.equal(vr.realName().safeParse(badName).success, false, `should reject ${badName}`);
  }
  assert.equal(vr.realName().safeParse('Dr. Ananya Sharma').success, true);

  assert.equal(vr.safeUrl.safeParse('javascript:alert(1)').success, false);
  assert.equal(vr.safeUrl.safeParse('https://school.example.com/doc.pdf').success, true);

  assert.equal(v.publicRegistrationSchema.safeParse({
    school: { name: 'Valid Academy', phone: '+91 98201 44556' },
    principal: { name: 'Valid Principal', email: 'vp@valid.edu', phone: '+91 98201 44557' },
    website_hp: 'http://bot.example.com',
  }).success, false);
});

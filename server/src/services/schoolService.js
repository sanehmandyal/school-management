import mongoose from 'mongoose';
import { Counter, School, User } from '../models/index.js';
import { hashPassword, temporaryPassword } from '../utils/security.js';
import { AppError } from '../utils/errors.js';

export async function nextSchoolCode(session) {
  const year = new Date().getFullYear();
  const counter = await Counter.findOneAndUpdate(
    { _id: `school-${year}` },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session }
  );
  return `SCH-${year}-${String(counter.seq).padStart(6, '0')}`;
}

// School and principal are written in one transaction: never one without the other.
export async function createSchoolWithPrincipal({ school, principal, source, status }) {
  const hasChosenPassword = Boolean(principal.password);
  const password = principal.password || temporaryPassword();
  const passwordHash = await hashPassword(password);
  const { password: _ignored, ...principalData } = principal;

  return mongoose.connection.transaction(async (session) => {
    const emailTaken = await User.findOne({ email: principalData.email }).setOptions({ crossTenant: true }).session(session);
    if (emailTaken) throw new AppError(409, 'EMAIL_IN_USE', 'That email already has an account');

    const schoolCode = await nextSchoolCode(session);
    const [createdSchool] = await School.create(
      [{ ...school, schoolCode, source, status, approvedAt: status === 'active' ? new Date() : undefined }],
      { session }
    );
    const [createdPrincipal] = await User.create(
      [{ ...principalData, role: 'principal', schoolId: createdSchool._id, passwordHash, mustChangePassword: !hasChosenPassword }],
      { session }
    );
    return { school: createdSchool, principal: createdPrincipal, temporaryPassword: password };
  });
}

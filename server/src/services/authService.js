import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { Role, School, Session, User } from '../models/index.js';
import { newRefreshToken, sha256, signAccessToken } from '../utils/security.js';

export async function issueSession(user, req, family = randomUUID()) {
  const refreshToken = newRefreshToken();
  const expiresAt = new Date(Date.now() + env.refreshTtlDays * 86_400_000);
  await Session.create({
    userId: user._id,
    family,
    tokenHash: sha256(refreshToken),
    expiresAt,
    userAgent: req.get('user-agent')?.slice(0, 200),
    ip: req.ip,
  });
  return { refreshToken, expiresAt, accessToken: signAccessToken({ userId: user._id, family }), family };
}

export const revokeFamily = (family) => Session.updateMany({ family, revokedAt: null }, { revokedAt: new Date() });
export const revokeUser = (userId, session) =>
  Session.updateMany({ userId, revokedAt: null }, { revokedAt: new Date() }, { session });

export async function describeUser(user) {
  const [role, school] = await Promise.all([
    Role.findOne({ key: user.role }).lean(),
    user.schoolId ? School.findById(user.schoolId).select('name schoolCode status').lean() : null,
  ]);
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    roleLabel: role?.label,
    permissions: role?.permissions ?? [],
    mustChangePassword: user.mustChangePassword,
    school: school && { name: school.name, schoolCode: school.schoolCode },
  };
}

export const findUserForLogin = (email) =>
  User.findOne({ email }).select('+passwordHash +failedLogins +lockedUntil').setOptions({ crossTenant: true });

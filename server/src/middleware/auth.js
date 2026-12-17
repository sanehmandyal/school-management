import { Role, School, Session, User } from '../models/index.js';
import { verifyAccessToken } from '../utils/security.js';
import { AppError, forbidden, unauthorized } from '../utils/errors.js';

export const SCHOOL_BLOCKED = {
  pending: 'Your school registration is awaiting approval',
  rejected: 'Your school registration was not approved',
  suspended: 'Your school account is suspended. Contact the platform administrator',
  deactivated: 'Your school account is deactivated',
};

// User, session and school are re-read on every request, so disabling a user or
// suspending a school takes effect immediately, not when the token expires.
export async function authenticate(req, _res, next) {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorized();

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw unauthorized('Session expired', 'TOKEN_EXPIRED');
  }

  const [user, live] = await Promise.all([
    User.findOne({ _id: payload.sub }).setOptions({ crossTenant: true }),
    Session.exists({ family: payload.sid, userId: payload.sub, revokedAt: null, expiresAt: { $gt: new Date() } }),
  ]);
  if (!user || !user.isActive || !live) throw unauthorized();

  if (user.role !== 'super_admin') {
    const school = await School.findById(user.schoolId);
    if (!school) throw unauthorized();
    if (school.status !== 'active') throw new AppError(403, 'SCHOOL_BLOCKED', SCHOOL_BLOCKED[school.status]);
    req.school = school;
    // The only tenant identifier that school routes are allowed to use.
    req.schoolId = school._id;
  }

  req.user = user;
  req.sessionFamily = payload.sid;
  next();
}

export function requirePasswordChanged(req, _res, next) {
  if (req.user.mustChangePassword) {
    throw new AppError(403, 'PASSWORD_CHANGE_REQUIRED', 'Change your temporary password to continue');
  }
  next();
}

export const requirePermission = (permission) => async (req, _res, next) => {
  const role = await Role.findOne({ key: req.user.role }).lean();
  if (!role?.permissions.includes(permission)) throw forbidden();
  req.permissions = role.permissions;
  next();
};

export function requireTenant(req, _res, next) {
  if (!req.schoolId) throw forbidden('This area is for school accounts');
  next();
}

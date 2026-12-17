import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { School, Session, User } from '../models/index.js';
import { authenticate, SCHOOL_BLOCKED } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { changePasswordSchema, loginSchema } from '../validators.js';
import { describeUser, findUserForLogin, issueSession, revokeFamily, revokeUser } from '../services/authService.js';
import { DUMMY_HASH, hashPassword, sha256, verifyPassword } from '../utils/security.js';
import { AppError, unauthorized } from '../utils/errors.js';
import { audit } from '../utils/http.js';

const COOKIE = 'refresh_token';
const cookieOptions = { httpOnly: true, secure: env.isProd, sameSite: 'strict', path: '/api/auth' };
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60_000;
const ROTATION_GRACE_MS = 10_000;

const limiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: env.authRateLimit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again later' } },
});

// CSRF protection for the two cookie-authenticated routes: a cross-site form
// cannot set a custom header, and a cross-origin script is stopped by CORS.
const requireAjax = (req, _res, next) => {
  if (req.get('x-requested-with') !== 'schoolos') throw new AppError(403, 'CSRF', 'Request blocked');
  next();
};

export const authRouter = Router();

async function respondWithSession(req, res, user, family) {
  const session = await issueSession(user, req, family);
  res.cookie(COOKIE, session.refreshToken, { ...cookieOptions, expires: session.expiresAt });
  res.json({ accessToken: session.accessToken, user: await describeUser(user) });
}

authRouter.post('/login', limiter, validate(loginSchema), async (req, res) => {
  const { email, password } = req.input;
  const user = await findUserForLogin(email);
  const locked = user?.lockedUntil && user.lockedUntil > new Date();
  const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  const invalid = unauthorized('Incorrect email or password', 'INVALID_CREDENTIALS');

  if (!user || locked) throw invalid;
  if (!valid) {
    const failures = user.failedLogins + 1;
    await User.updateOne(
      { _id: user._id },
      failures >= MAX_FAILURES ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } : { failedLogins: failures }
    ).setOptions({ crossTenant: true });
    await audit(req, 'auth.login_failed', { schoolId: user.schoolId, actor: user });
    throw invalid;
  }
  if (!user.isActive) throw new AppError(403, 'ACCOUNT_DISABLED', 'This account is disabled');
  if (user.schoolId) {
    const school = await School.findById(user.schoolId);
    if (school?.status !== 'active') throw new AppError(403, 'SCHOOL_BLOCKED', SCHOOL_BLOCKED[school?.status] ?? 'School unavailable');
  }

  await User.updateOne({ _id: user._id }, { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() }).setOptions({ crossTenant: true });
  await audit(req, 'auth.login', { schoolId: user.schoolId, actor: user });
  await respondWithSession(req, res, user);
});

authRouter.post('/refresh', requireAjax, async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (typeof token !== 'string') throw unauthorized();
  const now = new Date();

  // Atomic claim: only one request can rotate a given token.
  const current = await Session.findOneAndUpdate(
    { tokenHash: sha256(token), rotatedAt: null, revokedAt: null, expiresAt: { $gt: now } },
    { rotatedAt: now }
  );
  if (!current) {
    const seen = await Session.findOne({ tokenHash: sha256(token) });
    if (seen?.rotatedAt && !seen.revokedAt) {
      // Two tabs refreshing together is normal; a late replay means theft.
      if (now - seen.rotatedAt < ROTATION_GRACE_MS) throw unauthorized('Retry', 'REFRESH_RACE');
      await revokeFamily(seen.family);
    }
    res.clearCookie(COOKIE, cookieOptions);
    throw unauthorized();
  }

  const user = await User.findOne({ _id: current.userId }).setOptions({ crossTenant: true });
  const school = user?.schoolId ? await School.findById(user.schoolId) : null;
  if (!user?.isActive || (user.schoolId && school?.status !== 'active')) {
    await revokeFamily(current.family);
    res.clearCookie(COOKIE, cookieOptions);
    throw unauthorized();
  }
  await respondWithSession(req, res, user, current.family);
});

authRouter.post('/logout', requireAjax, async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (typeof token === 'string') {
    const session = await Session.findOne({ tokenHash: sha256(token) });
    if (session) await revokeFamily(session.family);
  }
  res.clearCookie(COOKIE, cookieOptions);
  res.status(204).end();
});

authRouter.get('/me', authenticate, async (req, res) => {
  res.json({ user: await describeUser(req.user) });
});

authRouter.post('/change-password', limiter, authenticate, validate(changePasswordSchema), async (req, res) => {
  const { currentPassword, newPassword } = req.input;
  const user = await User.findOne({ _id: req.user._id }).select('+passwordHash').setOptions({ crossTenant: true });
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    throw new AppError(400, 'WRONG_PASSWORD', 'Current password is incorrect');
  }
  if (currentPassword === newPassword) throw new AppError(400, 'SAME_PASSWORD', 'Choose a different password');

  user.passwordHash = await hashPassword(newPassword);
  user.mustChangePassword = false;
  await user.save();
  await revokeUser(user._id); // signs out every other device
  await audit(req, 'auth.password_changed', { schoolId: user.schoolId });
  await respondWithSession(req, res, user);
});

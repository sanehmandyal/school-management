import { Router } from 'express';
import mongoose from 'mongoose';
import { AuditLog, School, User } from '../models/index.js';
import { authenticate, requirePasswordChanged, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { newSchoolSchema, pageQuery, schoolQuery, statusActionSchema } from '../validators.js';
import { createSchoolWithPrincipal } from '../services/schoolService.js';
import { revokeUser } from '../services/authService.js';
import { SCHOOL_STATUSES, TRANSITIONS } from '../constants/schoolStatus.js';
import { hashPassword, temporaryPassword } from '../utils/security.js';
import { AppError, notFound } from '../utils/errors.js';
import { audit, escapeRegex, pageResult } from '../utils/http.js';

export const platformRouter = Router();
platformRouter.use(authenticate, requirePasswordChanged);

const read = requirePermission('platform:schools:read');
const write = requirePermission('platform:schools:write');

async function loadSchool(id) {
  const school = mongoose.isValidObjectId(id) ? await School.findById(id) : null;
  if (!school) throw notFound('School');
  return school;
}
const principalOf = (schoolId) => User.findOne({ schoolId, role: 'principal' });

platformRouter.get('/analytics', requirePermission('platform:analytics:read'), async (_req, res) => {
  const since = new Date();
  since.setMonth(since.getMonth() - 5, 1);
  since.setHours(0, 0, 0, 0);

  const [byStatus, monthly, totalUsers, storage, recent] = await Promise.all([
    School.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    School.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } },
    ]),
    User.countDocuments({ role: { $ne: 'super_admin' } }).setOptions({ crossTenant: true }),
    mongoose.connection.db.stats().catch(() => null),
    AuditLog.find().setOptions({ crossTenant: true }).sort({ createdAt: -1 }).limit(8).lean(),
  ]);

  const statusCounts = Object.fromEntries(SCHOOL_STATUSES.map((s) => [s, 0]));
  byStatus.forEach((row) => { statusCounts[row._id] = row.count; });

  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(since.getFullYear(), since.getMonth() + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return { month: key, count: monthly.find((m) => m._id === key)?.count ?? 0 };
  });

  res.json({
    totalSchools: Object.values(statusCounts).reduce((a, b) => a + b, 0),
    statusCounts,
    totalUsers,
    registrations: months,
    storageBytes: storage ? storage.dataSize + storage.indexSize : null,
    recentActivity: recent,
  });
});

platformRouter.get('/schools', read, validate(schoolQuery, 'query'), async (req, res) => {
  const { page, limit, search, status, sort } = req.input;
  const filter = {};
  if (status) filter.status = status;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { schoolCode: rx }];
  }
  const [items, total] = await Promise.all([
    School.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    School.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, req.input));
});

platformRouter.post('/schools', write, validate(newSchoolSchema), async (req, res) => {
  const result = await createSchoolWithPrincipal({ ...req.input, source: 'super_admin', status: 'active' });
  await audit(req, 'school.created', { schoolId: result.school._id, targetType: 'School', targetId: result.school._id });
  res.status(201).json(result);
});

platformRouter.get('/schools/:id', read, async (req, res) => {
  const school = await loadSchool(req.params.id);
  const [principal, userCount] = await Promise.all([
    principalOf(school._id),
    User.countDocuments({ schoolId: school._id }),
  ]);
  res.json({ school, principal, userCount });
});

platformRouter.post('/schools/:id/:action', write, validate(statusActionSchema), async (req, res, next) => {
  const { action } = req.params;
  if (action === 'reset-principal-password') return next();
  if (!Object.hasOwn(TRANSITIONS, action)) throw notFound('Action');
  const rule = TRANSITIONS[action];
  const school = await loadSchool(req.params.id);

  // Conditional update, so two admins cannot apply conflicting transitions.
  const updated = await School.findOneAndUpdate(
    { _id: school._id, status: { $in: rule.from } },
    { status: rule.to, statusReason: req.input.reason ?? '', ...(action === 'approve' && { approvedAt: new Date() }) },
    { returnDocument: 'after' }
  );
  if (!updated) throw new AppError(409, 'INVALID_TRANSITION', `Cannot ${action} a school that is ${school.status}`);

  let credentials;
  if (action === 'approve') {
    const principal = await principalOf(school._id);
    const password = temporaryPassword();
    principal.passwordHash = await hashPassword(password);
    principal.mustChangePassword = true;
    await principal.save();
    credentials = { email: principal.email, temporaryPassword: password };
  }
  if (rule.to !== 'active') {
    const users = await User.find({ schoolId: school._id }).select('_id').lean();
    await Promise.all(users.map((u) => revokeUser(u._id)));
  }
  await audit(req, `school.${action}`, { schoolId: school._id, targetType: 'School', targetId: school._id, meta: { reason: req.input.reason } });
  res.json({ school: updated, credentials });
});

platformRouter.post('/schools/:id/reset-principal-password', write, async (req, res) => {
  const school = await loadSchool(req.params.id);
  if (school.status === 'pending' || school.status === 'rejected') {
    throw new AppError(409, 'NOT_APPROVED', 'Approve the school first');
  }
  const principal = await principalOf(school._id);
  if (!principal) throw notFound('Principal');
  const password = temporaryPassword();
  principal.passwordHash = await hashPassword(password);
  principal.mustChangePassword = true;
  principal.isActive = true;
  await principal.save();
  await User.updateOne({ _id: principal._id, schoolId: school._id }, { failedLogins: 0, lockedUntil: null });
  await revokeUser(principal._id);
  await audit(req, 'school.principal_password_reset', { schoolId: school._id, targetType: 'User', targetId: principal._id });
  res.json({ credentials: { email: principal.email, temporaryPassword: password } });
});

platformRouter.get('/audit-logs', requirePermission('platform:audit:read'), validate(pageQuery, 'query'), async (req, res) => {
  const { page, limit } = req.input;
  const [items, total] = await Promise.all([
    AuditLog.find().setOptions({ crossTenant: true }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments().setOptions({ crossTenant: true }),
  ]);
  res.json(pageResult(items, total, req.input));
});

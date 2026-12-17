// Every query here is scoped by req.schoolId, which comes from the signed-in
// user's database record. No route accepts a school identifier from the client.
import { Router } from 'express';
import mongoose from 'mongoose';
import {
  AcademicEvent, Asset, Attendance, AuditLog, Building, Department, Examination,
  Fee, InventoryItem, MaintenanceRequest, Room, SchoolClass, Section, Staff, Student, Subject, Transaction, User,
} from '../models/index.js';
import { authenticate, requirePasswordChanged, requirePermission, requireTenant } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { newUserSchema, pageQuery, profileSchema, userQuery, userStateSchema } from '../validators.js';
import { revokeUser } from '../services/authService.js';
import { ASSIGNABLE_ROLES, canManageRole } from '../constants/rbac.js';
import { hashPassword, temporaryPassword } from '../utils/security.js';
import { AppError, forbidden, notFound } from '../utils/errors.js';
import { audit, escapeRegex, pageResult } from '../utils/http.js';
import { profileCompleteness } from '../utils/profile.js';
import { ensureSameSchool } from '../utils/tenant.js';
import { studentsRouter } from './students.js';
import { staffRouter } from './staff.js';
import { academicsRouter } from './academics.js';
import { attendanceRouter } from './attendance.js';
import { financeRouter } from './finance.js';
import { infrastructureRouter } from './infrastructure.js';
import { assetsRouter } from './assets.js';
import { maintenanceRouter } from './maintenance.js';
import { inventoryRouter } from './inventory.js';
import { libraryRouter } from './library.js';
import { transportRouter } from './transport.js';
import { safetyRouter } from './safety.js';
import { portalRouter } from './portal.js';
import { communicationRouter } from './communication.js';
import { documentsRouter } from './documents.js';
import { reportsRouter } from './reports.js';

export const schoolRouter = Router();
schoolRouter.use(authenticate, requirePasswordChanged, requireTenant);

schoolRouter.use('/students', studentsRouter);
schoolRouter.use('/staff', staffRouter);
schoolRouter.use('/academics', academicsRouter);
schoolRouter.use('/attendance', attendanceRouter);
schoolRouter.use('/finance', financeRouter);
schoolRouter.use('/infrastructure', infrastructureRouter);
schoolRouter.use('/assets', assetsRouter);
schoolRouter.use('/maintenance', maintenanceRouter);
schoolRouter.use('/inventory', inventoryRouter);
schoolRouter.use('/library', libraryRouter);
schoolRouter.use('/transport', transportRouter);
schoolRouter.use('/safety', safetyRouter);
schoolRouter.use('/portal', portalRouter);
schoolRouter.use('/communication', communicationRouter);
schoolRouter.use('/documents', documentsRouter);
schoolRouter.use('/reports', reportsRouter);

schoolRouter.get('/dashboard', requirePermission('school:dashboard:read'), async (req, res) => {
  const { schoolId } = req;
  const today = new Date().toISOString().slice(0, 10);
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [
    byRole, disabled, awaitingFirstLogin,
    totalStudents, totalTeachingStaff, totalNonTeachingStaff,
    totalClasses, totalSections, totalDepartments, totalSubjects,
    studentAttRows, staffAttRows, upcomingExams, upcomingEvents,
    totalBuildings, totalClassrooms, totalAssets, pendingFeeRows, monthlyCollectionRows,
    maintenanceRequests, lowStockItems,
  ] = await Promise.all([
    User.aggregate([{ $match: { schoolId } }, { $group: { _id: '$role', count: { $sum: 1 } } }]),
    User.countDocuments({ schoolId, isActive: false }),
    User.countDocuments({ schoolId, isActive: true, mustChangePassword: true }),
    Student.countDocuments({ schoolId, status: { $in: ['active', 'promoted'] } }),
    Staff.countDocuments({ schoolId, category: 'teaching', employmentStatus: 'active' }),
    Staff.countDocuments({ schoolId, category: { $ne: 'teaching' }, employmentStatus: 'active' }),
    SchoolClass.countDocuments({ schoolId }),
    Section.countDocuments({ schoolId }),
    Department.countDocuments({ schoolId }),
    Subject.countDocuments({ schoolId }),
    Attendance.aggregate([
      { $match: { schoolId, subjectType: 'student', date: today } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Attendance.aggregate([
      { $match: { schoolId, subjectType: 'staff', date: today } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Examination.find({ schoolId, endDate: { $gte: now } }).sort({ startDate: 1 }).limit(5).select('name type startDate endDate status').lean(),
    AcademicEvent.find({ schoolId, startDate: { $gte: now } }).sort({ startDate: 1 }).limit(5).select('title type startDate endDate').lean(),
    Building.countDocuments({ schoolId }),
    Room.countDocuments({ schoolId, roomType: 'classroom' }),
    Asset.countDocuments({ schoolId, status: { $ne: 'disposed' } }),
    Fee.aggregate([
      { $match: { schoolId, status: { $in: ['pending', 'partial'] } } },
      {
        $group: {
          _id: null,
          total: { $sum: { $max: [0, { $subtract: [{ $add: [{ $subtract: ['$amount', '$concession'] }, '$lateFee'] }, '$paidAmount'] }] } },
        },
      },
    ]),
    Transaction.aggregate([
      { $match: { schoolId, type: 'income', category: 'fee_payment', transactionDate: { $gte: monthStart } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    MaintenanceRequest.countDocuments({ schoolId, status: { $in: ['pending', 'approved', 'assigned', 'in_progress'] } }),
    InventoryItem.countDocuments({ schoolId, $expr: { $lte: ['$quantity', '$reorderLevel'] } }),
  ]);
  const toAttSummary = (rows) => {
    const out = { present: 0, absent: 0, late: 0, leave: 0, total: 0 };
    for (const r of rows) {
      if (out[r._id] !== undefined) out[r._id] = r.count;
      out.total += r.count;
    }
    return out;
  };
  const canAudit = req.permissions.includes('school:audit:read');
  const recentActivity = canAudit ? await AuditLog.find({ schoolId }).select('-ip').sort({ createdAt: -1 }).limit(8).lean() : [];
  const profile = profileCompleteness(req.school);

  const alerts = [];
  if (profile.percent < 100) alerts.push({ level: 'warning', message: `School profile is ${profile.percent}% complete` });
  if (awaitingFirstLogin) alerts.push({ level: 'info', message: `${awaitingFirstLogin} account(s) still use a temporary password` });

  res.json({
    totalUsers: byRole.reduce((sum, r) => sum + r.count, 0),
    usersByRole: byRole.map((r) => ({ role: r._id, count: r.count })),
    disabledUsers: disabled,
    awaitingFirstLogin,
    totalStudents,
    totalTeachingStaff,
    totalNonTeachingStaff,
    totalClasses,
    totalSections,
    totalDepartments,
    totalSubjects,
    totalBuildings,
    totalClassrooms,
    totalAssets,
    pendingFees: pendingFeeRows[0]?.total ?? 0,
    monthlyFeeCollection: monthlyCollectionRows[0]?.total ?? 0,
    maintenanceRequests,
    lowStockItems,
    studentAttendanceToday: toAttSummary(studentAttRows),
    staffAttendanceToday: toAttSummary(staffAttRows),
    upcomingExams,
    upcomingEvents,
    profile,
    alerts,
    recentActivity,
  });
});

schoolRouter.get('/profile', requirePermission('school:profile:read'), async (req, res) => {
  const principal = await User.findOne({ schoolId: req.schoolId, role: 'principal' }).select('name email phone');
  res.json({ school: req.school, principal });
});

schoolRouter.patch('/profile', requirePermission('school:profile:write'), validate(profileSchema), async (req, res) => {
  req.school.set(req.input);
  await req.school.save();
  await audit(req, 'school.profile_updated', { schoolId: req.schoolId, meta: { fields: Object.keys(req.input) } });
  res.json({ school: req.school });
});

schoolRouter.get('/users', requirePermission('school:users:read'), validate(userQuery, 'query'), async (req, res) => {
  const { page, limit, search, role } = req.input;
  const filter = { schoolId: req.schoolId };
  if (role) filter.role = role;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [items, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, req.input));
});

schoolRouter.post('/users', requirePermission('school:users:write'), validate(newUserSchema), async (req, res) => {
  if (!ASSIGNABLE_ROLES.includes(req.input.role) || !canManageRole(req.user.role, req.input.role)) {
    throw forbidden('You cannot create an account with that role');
  }
  if (req.input.studentId) {
    await ensureSameSchool(Student, req.input.studentId, req.schoolId, 'Student');
  }
  if (req.input.linkedStudentIds?.length) {
    await Promise.all(req.input.linkedStudentIds.map((id) => ensureSameSchool(Student, id, req.schoolId, 'Linked student')));
  }
  const password = temporaryPassword();
  let user;
  try {
    user = await User.create({ ...req.input, schoolId: req.schoolId, passwordHash: await hashPassword(password) });
  } catch (error) {
    if (error.code === 11000) throw new AppError(409, 'EMAIL_IN_USE', 'That email already has an account');
    throw error;
  }
  await audit(req, 'user.created', { schoolId: req.schoolId, targetType: 'User', targetId: user._id, meta: { role: user.role } });
  res.status(201).json({ user, temporaryPassword: password });
});

// A user from another school is indistinguishable from one that does not exist.
async function loadManagedUser(req) {
  const { id } = req.params;
  const user = mongoose.isValidObjectId(id) ? await User.findOne({ _id: id, schoolId: req.schoolId }) : null;
  if (!user) throw notFound('User');
  if (!canManageRole(req.user.role, user.role)) throw forbidden('You cannot manage this account');
  return user;
}

schoolRouter.patch('/users/:id', requirePermission('school:users:write'), validate(userStateSchema), async (req, res) => {
  const user = await loadManagedUser(req);
  user.isActive = req.input.isActive;
  await user.save();
  if (!user.isActive) await revokeUser(user._id);
  await audit(req, user.isActive ? 'user.enabled' : 'user.disabled', { schoolId: req.schoolId, targetType: 'User', targetId: user._id });
  res.json({ user });
});

schoolRouter.post('/users/:id/reset-password', requirePermission('school:users:write'), async (req, res) => {
  const user = await loadManagedUser(req);
  const password = temporaryPassword();
  user.passwordHash = await hashPassword(password);
  user.mustChangePassword = true;
  await user.save();
  await User.updateOne({ _id: user._id, schoolId: req.schoolId }, { failedLogins: 0, lockedUntil: null });
  await revokeUser(user._id);
  await audit(req, 'user.password_reset', { schoolId: req.schoolId, targetType: 'User', targetId: user._id });
  res.json({ temporaryPassword: password });
});

schoolRouter.get('/audit-logs', requirePermission('school:audit:read'), validate(pageQuery, 'query'), async (req, res) => {
  const { page, limit } = req.input;
  const filter = { schoolId: req.schoolId };
  const [items, total] = await Promise.all([
    // Platform staff IP addresses are not shown to schools.
    AuditLog.find(filter).select('-ip').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, req.input));
});

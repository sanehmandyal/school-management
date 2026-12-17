import { Router } from 'express';
import { Department, SalaryRecord, Staff, StaffLeave } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  leaveCreateSchema,
  leaveReviewSchema,
  salaryCreateSchema,
  staffCreateSchema,
  staffQuerySchema,
  staffUpdateSchema,
} from '../validatorsPhase2.js';
import { audit, escapeRegex, pageResult } from '../utils/http.js';
import { ensureSameSchool, loadTenantDoc, nextTenantCode } from '../utils/tenant.js';

export const staffRouter = Router();

staffRouter.get('/', requirePermission('school:staff:read'), validate(staffQuerySchema, 'query'), async (req, res) => {
  const { page, limit, search, category, departmentId, employmentStatus } = req.input;
  const filter = { schoolId: req.schoolId };
  if (category) filter.category = category;
  if (departmentId) filter.departmentId = departmentId;
  if (employmentStatus) filter.employmentStatus = employmentStatus;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { employeeCode: rx }, { designation: rx }, { email: rx }];
  }
  const [items, total] = await Promise.all([
    Staff.find(filter)
      .populate({ path: 'departmentId', select: 'name', match: { schoolId: req.schoolId } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Staff.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, req.input));
});

staffRouter.post('/', requirePermission('school:staff:write'), validate(staffCreateSchema), async (req, res) => {
  await ensureSameSchool(Department, req.input.departmentId, req.schoolId, 'Department');
  const employeeCode = await nextTenantCode(req.schoolId, 'staff', 'EMP');
  const staff = await Staff.create({ ...req.input, schoolId: req.schoolId, employeeCode });
  await audit(req, 'staff.created', { schoolId: req.schoolId, targetType: 'Staff', targetId: staff._id, meta: { employeeCode } });
  res.status(201).json({ staff });
});

staffRouter.get('/leaves', requirePermission('school:staff:read'), async (req, res) => {
  const items = await StaffLeave.find({ schoolId: req.schoolId })
    .populate({ path: 'staffId', select: 'name employeeCode designation', match: { schoolId: req.schoolId } })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({ items });
});

staffRouter.post('/leaves', requirePermission('school:staff:write'), validate(leaveCreateSchema), async (req, res) => {
  await ensureSameSchool(Staff, req.input.staffId, req.schoolId, 'Staff member');
  const leave = await StaffLeave.create({ ...req.input, schoolId: req.schoolId });
  await audit(req, 'staff.leave_requested', { schoolId: req.schoolId, targetType: 'StaffLeave', targetId: leave._id });
  res.status(201).json({ leave });
});

staffRouter.patch('/leaves/:id', requirePermission('school:staff:write'), validate(leaveReviewSchema), async (req, res) => {
  const leave = await loadTenantDoc(StaffLeave, req.params.id, req.schoolId, 'Leave request');
  leave.status = req.input.status;
  leave.reviewedBy = req.user._id;
  await leave.save();
  await audit(req, `staff.leave_${req.input.status}`, { schoolId: req.schoolId, targetType: 'StaffLeave', targetId: leave._id });
  res.json({ leave });
});

staffRouter.get('/payroll', requirePermission('school:staff:read'), async (req, res) => {
  const filter = { schoolId: req.schoolId };
  if (req.query.month) filter.month = String(req.query.month);
  const items = await SalaryRecord.find(filter)
    .populate({ path: 'staffId', select: 'name employeeCode designation category', match: { schoolId: req.schoolId } })
    .sort({ month: -1, createdAt: -1 })
    .limit(200)
    .lean();
  res.json({ items });
});

staffRouter.post('/payroll', requirePermission('school:staff:write'), validate(salaryCreateSchema), async (req, res) => {
  await ensureSameSchool(Staff, req.input.staffId, req.schoolId, 'Staff member');
  const netPaid = Math.max(0, req.input.basic + req.input.allowances - req.input.deductions);
  const record = await SalaryRecord.create({
    ...req.input,
    schoolId: req.schoolId,
    netPaid,
    paidAt: req.input.status === 'paid' ? new Date() : undefined,
  });
  await audit(req, 'staff.salary_recorded', {
    schoolId: req.schoolId,
    targetType: 'SalaryRecord',
    targetId: record._id,
    meta: { month: record.month, netPaid },
  });
  res.status(201).json({ record });
});

staffRouter.get('/:id', requirePermission('school:staff:read'), async (req, res) => {
  const staff = await loadTenantDoc(Staff, req.params.id, req.schoolId, 'Staff member');
  await staff.populate({ path: 'departmentId', select: 'name', match: { schoolId: req.schoolId } });
  res.json({ staff });
});

staffRouter.patch('/:id', requirePermission('school:staff:write'), validate(staffUpdateSchema), async (req, res) => {
  const staff = await loadTenantDoc(Staff, req.params.id, req.schoolId, 'Staff member');
  await ensureSameSchool(Department, req.input.departmentId, req.schoolId, 'Department');
  staff.set(req.input);
  await staff.save();
  await audit(req, 'staff.updated', { schoolId: req.schoolId, targetType: 'Staff', targetId: staff._id });
  res.json({ staff });
});

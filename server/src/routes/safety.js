import { Router } from 'express';
import { Building, SafetyInspection } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { safetyCreateSchema } from '../validatorsPhase4.js';
import { audit } from '../utils/http.js';
import { ensureSameSchool, nextTenantCode } from '../utils/tenant.js';

export const safetyRouter = Router();

safetyRouter.get('/', requirePermission('school:safety:read'), async (req, res) => {
  const filter = { schoolId: req.schoolId };
  if (req.query.area) filter.area = String(req.query.area);
  if (req.query.status) filter.status = String(req.query.status);
  const items = await SafetyInspection.find(filter)
    .populate({ path: 'buildingId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'inspectorId', select: 'name role', match: { schoolId: req.schoolId } })
    .sort({ inspectionDate: -1 })
    .limit(100)
    .lean();
  res.json({ items });
});

safetyRouter.post('/', requirePermission('school:safety:write'), validate(safetyCreateSchema), async (req, res) => {
  await ensureSameSchool(Building, req.input.buildingId, req.schoolId, 'Building');
  const inspectionCode = await nextTenantCode(req.schoolId, 'safety', 'SAF', { withYear: true });
  const inspection = await SafetyInspection.create({
    ...req.input,
    schoolId: req.schoolId,
    inspectionCode,
    inspectorId: req.user._id,
    inspectionDate: req.input.inspectionDate ?? new Date(),
  });
  await audit(req, 'safety.inspection_submitted', { schoolId: req.schoolId, targetType: 'SafetyInspection', targetId: inspection._id });
  res.status(201).json({ inspection });
});

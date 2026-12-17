import { Router } from 'express';
import { Asset, Building, Floor, MaintenanceRequest, Room, Staff } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { maintenanceCreateSchema, maintenanceQuerySchema, maintenanceUpdateSchema } from '../validatorsPhase4.js';
import { audit, pageResult } from '../utils/http.js';
import { ensureSameSchool, loadTenantDoc, nextTenantCode } from '../utils/tenant.js';

export const maintenanceRouter = Router();

maintenanceRouter.get('/', requirePermission('school:maintenance:read'), validate(maintenanceQuerySchema, 'query'), async (req, res) => {
  const { page, limit, status, priority, category } = req.input;
  const filter = { schoolId: req.schoolId };
  if (status) filter.status = status;
  if (priority) filter.priority = priority;
  if (category) filter.category = category;

  const [items, total] = await Promise.all([
    MaintenanceRequest.find(filter)
      .populate({ path: 'buildingId', select: 'name', match: { schoolId: req.schoolId } })
      .populate({ path: 'roomId', select: 'roomNumber', match: { schoolId: req.schoolId } })
      .populate({ path: 'assetId', select: 'name assetCode', match: { schoolId: req.schoolId } })
      .populate({ path: 'assignedTechnicianId', select: 'name employeeCode', match: { schoolId: req.schoolId } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    MaintenanceRequest.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, req.input));
});

maintenanceRouter.post('/', requirePermission('school:maintenance:write'), validate(maintenanceCreateSchema), async (req, res) => {
  await Promise.all([
    ensureSameSchool(Building, req.input.buildingId, req.schoolId, 'Building'),
    ensureSameSchool(Floor, req.input.floorId, req.schoolId, 'Floor'),
    ensureSameSchool(Room, req.input.roomId, req.schoolId, 'Room'),
    ensureSameSchool(Asset, req.input.assetId, req.schoolId, 'Asset'),
  ]);
  const requestCode = await nextTenantCode(req.schoolId, 'maintenance', 'MNT', { withYear: true });
  const request = await MaintenanceRequest.create({
    ...req.input,
    schoolId: req.schoolId,
    requestCode,
    reportedBy: req.user._id,
  });

  if (req.input.assetId) {
    await Asset.updateOne(
      { _id: req.input.assetId, schoolId: req.schoolId },
      { $set: { status: 'under_maintenance' } }
    );
  }
  await audit(req, 'maintenance.requested', { schoolId: req.schoolId, targetType: 'MaintenanceRequest', targetId: request._id });
  res.status(201).json({ request });
});

maintenanceRouter.patch('/:id', requirePermission('school:maintenance:write'), validate(maintenanceUpdateSchema), async (req, res) => {
  const doc = await loadTenantDoc(MaintenanceRequest, req.params.id, req.schoolId, 'Maintenance request');
  await ensureSameSchool(Staff, req.input.assignedTechnicianId, req.schoolId, 'Technician');

  const prevStatus = doc.status;
  doc.set(req.input);
  if (req.input.status === 'completed' && prevStatus !== 'completed') {
    doc.completedAt = new Date();
  }
  await doc.save();

  // Automatically update corresponding asset's maintenance history
  if (doc.assetId && req.input.status === 'completed' && prevStatus !== 'completed') {
    await Asset.updateOne(
      { _id: doc.assetId, schoolId: req.schoolId },
      {
        $set: { status: 'active', lastInspectionDate: new Date() },
        $push: {
          maintenanceHistory: {
            date: new Date(),
            description: `${doc.requestCode}: ${doc.completionDetails || doc.description}`,
            cost: doc.repairCost || 0,
            performedBy: req.user.name,
            status: 'active',
          },
        },
      }
    );
  }

  await audit(req, 'maintenance.updated', {
    schoolId: req.schoolId,
    targetType: 'MaintenanceRequest',
    targetId: doc._id,
    meta: { status: doc.status },
  });
  res.json({ request: doc });
});

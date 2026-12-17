import { Router } from 'express';
import QRCode from 'qrcode';
import { Asset, AssetAssignment, Building, Department, Floor, Room, Staff } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  assetCreateSchema, assetMaintenanceLogSchema,
  assetQuerySchema, assetUpdateSchema,
} from '../validatorsPhase3.js';
import { audit, escapeRegex, pageResult } from '../utils/http.js';
import { ensureSameSchool, loadTenantDoc, nextTenantCode } from '../utils/tenant.js';

export const assetsRouter = Router();
const read = requirePermission('school:assets:read');
const write = requirePermission('school:assets:write');

async function validateAssetRefs(schoolId, input) {
  await Promise.all([
    ensureSameSchool(Building, input.buildingId, schoolId, 'Building'),
    ensureSameSchool(Floor, input.floorId, schoolId, 'Floor'),
    ensureSameSchool(Room, input.roomId, schoolId, 'Room'),
    ensureSameSchool(Department, input.departmentId, schoolId, 'Department'),
    ensureSameSchool(Staff, input.assignedStaffId, schoolId, 'Assigned staff'),
  ]);
}

assetsRouter.get('/', read, validate(assetQuerySchema, 'query'), async (req, res) => {
  const { page, limit, search, group, status, roomId } = req.input;
  const filter = { schoolId: req.schoolId };
  if (group) filter.group = group;
  if (status) filter.status = status;
  if (roomId) filter.roomId = roomId;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: rx }, { assetCode: rx }, { category: rx }, { serialNumber: rx }, { barcodeValue: rx }];
  }

  const [items, total] = await Promise.all([
    Asset.find(filter)
      .populate({ path: 'buildingId', select: 'name', match: { schoolId: req.schoolId } })
      .populate({ path: 'floorId', select: 'floorNumber name', match: { schoolId: req.schoolId } })
      .populate({ path: 'roomId', select: 'roomNumber roomType', match: { schoolId: req.schoolId } })
      .populate({ path: 'departmentId', select: 'name', match: { schoolId: req.schoolId } })
      .populate({ path: 'assignedStaffId', select: 'name employeeCode', match: { schoolId: req.schoolId } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Asset.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, req.input));
});

assetsRouter.post('/', write, validate(assetCreateSchema), async (req, res) => {
  await validateAssetRefs(req.schoolId, req.input);
  const assetCode = await nextTenantCode(req.schoolId, 'asset', 'AST', { withYear: true });
  const barcodeValue = `${req.school.schoolCode}-${assetCode}`;
  const asset = await Asset.create({ ...req.input, schoolId: req.schoolId, assetCode, barcodeValue });

  if (req.input.assignedStaffId || req.input.roomId || req.input.departmentId) {
    await AssetAssignment.create({
      schoolId: req.schoolId,
      assetId: asset._id,
      assignedStaffId: req.input.assignedStaffId ?? null,
      roomId: req.input.roomId ?? null,
      departmentId: req.input.departmentId ?? null,
      notes: 'Initial assignment',
    });
  }
  await audit(req, 'asset.created', { schoolId: req.schoolId, targetType: 'Asset', targetId: asset._id, meta: { assetCode } });
  res.status(201).json({ asset });
});

assetsRouter.get('/:id/qr', read, async (req, res) => {
  const asset = await loadTenantDoc(Asset, req.params.id, req.schoolId, 'Asset');
  const payload = JSON.stringify({
    schoolCode: req.school.schoolCode,
    assetCode: asset.assetCode,
    barcodeValue: asset.barcodeValue,
    name: asset.name,
  });
  const qrDataUrl = await QRCode.toDataURL(payload, { width: 220, margin: 1 });
  res.json({
    assetCode: asset.assetCode,
    barcodeValue: asset.barcodeValue,
    qrDataUrl,
  });
});

assetsRouter.patch('/:id', write, validate(assetUpdateSchema), async (req, res) => {
  const asset = await loadTenantDoc(Asset, req.params.id, req.schoolId, 'Asset');
  await validateAssetRefs(req.schoolId, req.input);
  asset.set(req.input);
  await asset.save();
  await audit(req, 'asset.updated', { schoolId: req.schoolId, targetType: 'Asset', targetId: asset._id });
  res.json({ asset });
});

assetsRouter.post('/:id/maintenance', write, validate(assetMaintenanceLogSchema), async (req, res) => {
  const asset = await loadTenantDoc(Asset, req.params.id, req.schoolId, 'Asset');
  asset.maintenanceHistory.push({
    date: new Date(),
    description: req.input.description,
    cost: req.input.cost,
    performedBy: req.input.performedBy || req.user.name,
    status: req.input.status || asset.status,
  });
  asset.lastInspectionDate = new Date();
  if (req.input.status) asset.status = req.input.status;
  await asset.save();
  await audit(req, 'asset.maintenance_logged', { schoolId: req.schoolId, targetType: 'Asset', targetId: asset._id });
  res.json({ asset });
});

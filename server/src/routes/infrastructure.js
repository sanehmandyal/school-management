import { Router } from 'express';
import { Building, Department, Floor, Room, SchoolClass, Staff } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  buildingCreateSchema, buildingUpdateSchema,
  floorCreateSchema, roomCreateSchema, roomUpdateSchema,
} from '../validatorsPhase3.js';
import { AppError } from '../utils/errors.js';
import { audit } from '../utils/http.js';
import { ensureSameSchool, loadTenantDoc, nextTenantCode } from '../utils/tenant.js';

export const infrastructureRouter = Router();
const read = requirePermission('school:infrastructure:read');
const write = requirePermission('school:infrastructure:write');

// Buildings
infrastructureRouter.get('/buildings', read, async (req, res) => {
  const items = await Building.find({ schoolId: req.schoolId }).sort({ name: 1 }).lean();
  res.json({ items });
});

infrastructureRouter.post('/buildings', write, validate(buildingCreateSchema), async (req, res) => {
  const buildingCode = await nextTenantCode(req.schoolId, 'building', 'BLD', { pad: 3 });
  const building = await Building.create({ ...req.input, schoolId: req.schoolId, buildingCode });
  await audit(req, 'infrastructure.building_created', { schoolId: req.schoolId, targetType: 'Building', targetId: building._id });
  res.status(201).json({ building });
});

infrastructureRouter.patch('/buildings/:id', write, validate(buildingUpdateSchema), async (req, res) => {
  const building = await loadTenantDoc(Building, req.params.id, req.schoolId, 'Building');
  building.set(req.input);
  await building.save();
  res.json({ building });
});

infrastructureRouter.delete('/buildings/:id', write, async (req, res) => {
  const building = await loadTenantDoc(Building, req.params.id, req.schoolId, 'Building');
  await Building.deleteOne({ _id: building._id, schoolId: req.schoolId });
  res.json({ deleted: true });
});

// Floors
infrastructureRouter.get('/floors', read, async (req, res) => {
  const filter = { schoolId: req.schoolId };
  if (req.query.buildingId) filter.buildingId = req.query.buildingId;
  const items = await Floor.find(filter)
    .populate({ path: 'buildingId', select: 'name buildingCode', match: { schoolId: req.schoolId } })
    .sort({ floorNumber: 1 })
    .lean();
  res.json({ items });
});

infrastructureRouter.post('/floors', write, validate(floorCreateSchema), async (req, res) => {
  await ensureSameSchool(Building, req.input.buildingId, req.schoolId, 'Building');
  const floorCode = await nextTenantCode(req.schoolId, 'floor', 'FLR', { pad: 3 });
  const floor = await Floor.create({ ...req.input, schoolId: req.schoolId, floorCode });
  res.status(201).json({ floor });
});

infrastructureRouter.delete('/floors/:id', write, async (req, res) => {
  const floor = await loadTenantDoc(Floor, req.params.id, req.schoolId, 'Floor');
  await Floor.deleteOne({ _id: floor._id, schoolId: req.schoolId });
  res.json({ deleted: true });
});

// Rooms
infrastructureRouter.get('/rooms', read, async (req, res) => {
  const filter = { schoolId: req.schoolId };
  if (req.query.buildingId) filter.buildingId = req.query.buildingId;
  if (req.query.floorId) filter.floorId = req.query.floorId;
  if (req.query.roomType) filter.roomType = req.query.roomType;
  const items = await Room.find(filter)
    .populate({ path: 'buildingId', select: 'name buildingCode', match: { schoolId: req.schoolId } })
    .populate({ path: 'floorId', select: 'floorNumber name', match: { schoolId: req.schoolId } })
    .populate({ path: 'departmentId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'classId', select: 'name', match: { schoolId: req.schoolId } })
    .populate({ path: 'assignedStaffId', select: 'name employeeCode', match: { schoolId: req.schoolId } })
    .sort({ roomNumber: 1 })
    .lean();
  res.json({ items });
});

async function validateRoomRefs(schoolId, input) {
  await Promise.all([
    ensureSameSchool(Building, input.buildingId, schoolId, 'Building'),
    ensureSameSchool(Floor, input.floorId, schoolId, 'Floor'),
    ensureSameSchool(Department, input.departmentId, schoolId, 'Department'),
    ensureSameSchool(SchoolClass, input.classId, schoolId, 'Class'),
    ensureSameSchool(Staff, input.assignedStaffId, schoolId, 'Assigned staff'),
  ]);
  if (input.buildingId && input.floorId) {
    const floor = await Floor.findOne({ _id: input.floorId, schoolId }).select('buildingId').lean();
    if (floor && String(floor.buildingId) !== String(input.buildingId)) {
      throw new AppError(400, 'INVALID_REFERENCE', 'Floor does not belong to the selected building');
    }
  }
}

infrastructureRouter.post('/rooms', write, validate(roomCreateSchema), async (req, res) => {
  await validateRoomRefs(req.schoolId, req.input);
  const roomCode = await nextTenantCode(req.schoolId, 'room', 'RM', { pad: 3 });
  const room = await Room.create({ ...req.input, schoolId: req.schoolId, roomCode });
  await audit(req, 'infrastructure.room_created', { schoolId: req.schoolId, targetType: 'Room', targetId: room._id });
  res.status(201).json({ room });
});

infrastructureRouter.patch('/rooms/:id', write, validate(roomUpdateSchema), async (req, res) => {
  const room = await loadTenantDoc(Room, req.params.id, req.schoolId, 'Room');
  await validateRoomRefs(req.schoolId, {
    buildingId: req.input.buildingId ?? room.buildingId,
    floorId: req.input.floorId ?? room.floorId,
    ...req.input,
  });
  room.set(req.input);
  await room.save();
  res.json({ room });
});

infrastructureRouter.delete('/rooms/:id', write, async (req, res) => {
  const room = await loadTenantDoc(Room, req.params.id, req.schoolId, 'Room');
  await Room.deleteOne({ _id: room._id, schoolId: req.schoolId });
  res.json({ deleted: true });
});

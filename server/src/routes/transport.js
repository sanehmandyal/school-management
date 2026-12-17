import { Router } from 'express';
import { Route, Staff, Student, Vehicle } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { fuelLogSchema, routeAssignStudentSchema, routeCreateSchema, vehicleCreateSchema } from '../validatorsPhase4.js';
import { audit } from '../utils/http.js';
import { ensureSameSchool, loadTenantDoc, nextTenantCode } from '../utils/tenant.js';

export const transportRouter = Router();
const read = requirePermission('school:transport:read');
const write = requirePermission('school:transport:write');

transportRouter.get('/vehicles', read, async (req, res) => {
  const items = await Vehicle.find({ schoolId: req.schoolId })
    .populate({ path: 'driverId', select: 'name employeeCode phone', match: { schoolId: req.schoolId } })
    .sort({ vehicleCode: 1 })
    .lean();
  res.json({ items });
});

transportRouter.post('/vehicles', write, validate(vehicleCreateSchema), async (req, res) => {
  await ensureSameSchool(Staff, req.input.driverId, req.schoolId, 'Driver');
  const vehicleCode = await nextTenantCode(req.schoolId, 'vehicle', 'BUS', { pad: 3 });
  const vehicle = await Vehicle.create({ ...req.input, schoolId: req.schoolId, vehicleCode });
  await audit(req, 'transport.vehicle_created', { schoolId: req.schoolId, targetType: 'Vehicle', targetId: vehicle._id });
  res.status(201).json({ vehicle });
});

transportRouter.post('/vehicles/:id/fuel', write, validate(fuelLogSchema), async (req, res) => {
  const vehicle = await loadTenantDoc(Vehicle, req.params.id, req.schoolId, 'Vehicle');
  vehicle.fuelLogs.push({ ...req.input, date: new Date() });
  await vehicle.save();
  res.json({ vehicle });
});

transportRouter.get('/routes', read, async (req, res) => {
  const items = await Route.find({ schoolId: req.schoolId })
    .populate({ path: 'vehicleId', select: 'vehicleCode registrationNumber', match: { schoolId: req.schoolId } })
    .populate({ path: 'assignedStudents.studentId', select: 'fullName studentCode', match: { schoolId: req.schoolId } })
    .sort({ routeCode: 1 })
    .lean();
  res.json({ items });
});

transportRouter.post('/routes', write, validate(routeCreateSchema), async (req, res) => {
  await ensureSameSchool(Vehicle, req.input.vehicleId, req.schoolId, 'Vehicle');
  const routeCode = await nextTenantCode(req.schoolId, 'route', 'RT', { pad: 3 });
  const route = await Route.create({ ...req.input, schoolId: req.schoolId, routeCode });
  await audit(req, 'transport.route_created', { schoolId: req.schoolId, targetType: 'Route', targetId: route._id });
  res.status(201).json({ route });
});

transportRouter.post('/routes/:id/assign', write, validate(routeAssignStudentSchema), async (req, res) => {
  const route = await loadTenantDoc(Route, req.params.id, req.schoolId, 'Route');
  await ensureSameSchool(Student, req.input.studentId, req.schoolId, 'Student');
  route.assignedStudents = route.assignedStudents.filter((s) => String(s.studentId) !== req.input.studentId);
  route.assignedStudents.push(req.input);
  await route.save();
  res.json({ route });
});

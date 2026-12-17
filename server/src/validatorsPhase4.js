import { z } from 'zod';
import { MAINTENANCE_CATEGORIES, MAINTENANCE_STATUSES } from './models/Maintenance.js';
import { INVENTORY_CATEGORIES } from './models/Inventory.js';
import { SAFETY_AREAS } from './models/Safety.js';
import { optional, realEmail, realName, strictPhone, text } from './utils/validationRules.js';

const name = realName();
const email = realEmail;
const phone = strictPhone;
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid ID');
const optId = z.union([z.literal(''), z.null(), objectId]).optional().transform((v) => (v === '' ? null : v));
const isoDate = z.coerce.date();
const optDate = z.union([z.literal(''), z.null(), isoDate]).optional().transform((v) => (v === '' ? null : v));
const paging = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
};

// Maintenance
export const maintenanceCreateSchema = z.strictObject({
  category: z.enum(MAINTENANCE_CATEGORIES),
  buildingId: optId,
  floorId: optId,
  roomId: optId,
  assetId: optId,
  description: text(500).min(4),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  expectedCompletionDate: optDate,
});

export const maintenanceUpdateSchema = z.strictObject({
  status: z.enum(MAINTENANCE_STATUSES).optional(),
  assignedTechnicianId: optId,
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  expectedCompletionDate: optDate,
  repairCost: z.coerce.number().min(0).optional(),
  completionDetails: text(500).optional(),
});

export const maintenanceQuerySchema = z.strictObject({
  ...paging,
  status: z.enum(MAINTENANCE_STATUSES).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  category: z.enum(MAINTENANCE_CATEGORIES).optional(),
});

// Inventory & Purchase
export const supplierCreateSchema = z.strictObject({
  name,
  contactPerson: text(100).optional(),
  phone: optional(phone),
  email: optional(email),
  address: text(200).optional(),
  category: text(80).optional(),
});

export const inventoryCreateSchema = z.strictObject({
  name,
  category: z.enum(INVENTORY_CATEGORIES).default('other'),
  unit: text(20).default('pcs'),
  quantity: z.coerce.number().min(0).default(0),
  reorderLevel: z.coerce.number().min(0).default(10),
  supplierId: optId,
  location: text(100).optional(),
});

export const stockMoveSchema = z.strictObject({
  type: z.enum(['entry', 'issue', 'return']),
  quantity: z.coerce.number().int().min(1),
  staffId: optId,
  notes: text(200).optional(),
});

export const purchaseCreateSchema = z.strictObject({
  supplierId: objectId,
  items: z.array(z.strictObject({
    itemId: optId,
    name: text(120).min(1),
    quantity: z.coerce.number().int().min(1),
    unitPrice: z.coerce.number().min(0),
  })).min(1).max(50),
  invoiceNumber: text(60).optional(),
  status: z.enum(['ordered', 'received']).default('received'),
});

// Library
export const bookCreateSchema = z.strictObject({
  title: name,
  author: name,
  isbn: text(30).optional(),
  publisher: text(100).optional(),
  category: text(60).default('General'),
  quantity: z.coerce.number().int().min(1).default(1),
  shelfLocation: text(60).optional(),
});

export const bookIssueSchema = z.strictObject({
  bookId: objectId,
  borrowerType: z.enum(['student', 'staff']),
  studentId: optId,
  staffId: optId,
  dueDate: isoDate,
});

export const bookReturnSchema = z.strictObject({
  fineAmount: z.coerce.number().min(0).default(0),
  finePaid: z.boolean().default(false),
});

// Transport
export const vehicleCreateSchema = z.strictObject({
  registrationNumber: text(30).min(3),
  model: text(80).optional(),
  capacity: z.coerce.number().int().min(1).max(120).default(40),
  driverId: optId,
  conductorName: text(100).optional(),
  conductorPhone: optional(phone),
  insuranceExpiry: optDate,
  fitnessExpiry: optDate,
  status: z.enum(['active', 'maintenance', 'inactive']).default('active'),
});

export const fuelLogSchema = z.strictObject({
  liters: z.coerce.number().positive(),
  cost: z.coerce.number().min(0),
  odometer: z.coerce.number().min(0).optional(),
});

export const routeCreateSchema = z.strictObject({
  name,
  vehicleId: optId,
  stops: z.array(z.strictObject({
    name: text(100).min(1),
    pickupTime: text(10).optional(),
    dropTime: text(10).optional(),
    feeAmount: z.coerce.number().min(0).default(0),
  })).optional(),
});

export const routeAssignStudentSchema = z.strictObject({
  studentId: objectId,
  stopName: text(100).min(1),
});

// Safety
export const safetyCreateSchema = z.strictObject({
  area: z.enum(SAFETY_AREAS),
  buildingId: optId,
  inspectionDate: optDate,
  score: z.coerce.number().int().min(0).max(100).default(100),
  status: z.enum(['compliant', 'needs_attention', 'critical']).default('compliant'),
  findings: text(500).optional(),
  actionRequired: text(400).optional(),
});

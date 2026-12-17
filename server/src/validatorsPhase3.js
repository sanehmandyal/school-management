import { z } from 'zod';
import { FEE_TYPES, TRANSACTION_CATEGORIES } from './models/Finance.js';
import { ROOM_TYPES } from './models/Infrastructure.js';
import { ASSET_GROUPS, ASSET_STATUSES } from './models/Asset.js';

const text = (max = 120) => z.string().trim().max(max);
const name = text().min(2, 'At least 2 characters');
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid ID');
const optId = z.union([z.literal(''), z.null(), objectId]).optional().transform((v) => (v === '' ? null : v));
const isoDate = z.coerce.date();
const optDate = z.union([z.literal(''), z.null(), isoDate]).optional().transform((v) => (v === '' ? null : v));
const paging = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(15),
};

// Fees & Finance
export const feeCreateSchema = z.strictObject({
  studentId: objectId,
  sessionId: optId,
  feeType: z.enum(FEE_TYPES),
  title: name,
  month: text(10).optional(),
  amount: z.coerce.number().min(0),
  concession: z.coerce.number().min(0).default(0),
  lateFee: z.coerce.number().min(0).default(0),
  dueDate: isoDate,
  remarks: text(300).optional(),
});

export const feePaymentSchema = z.strictObject({
  amount: z.coerce.number().positive('Payment amount must be greater than 0'),
  paymentMethod: z.enum(['cash', 'card', 'bank_transfer', 'upi', 'online']).default('cash'),
  reference: text(80).optional(),
  remarks: text(300).optional(),
});

export const feeRefundSchema = z.strictObject({
  amount: z.coerce.number().positive(),
  reason: text(300).optional(),
});

export const feeQuerySchema = z.strictObject({
  ...paging,
  studentId: optId,
  feeType: z.enum(FEE_TYPES).optional(),
  status: z.enum(['pending', 'partial', 'paid', 'refunded']).optional(),
});

export const transactionCreateSchema = z.strictObject({
  type: z.enum(['income', 'expense']),
  category: z.enum(TRANSACTION_CATEGORIES),
  amount: z.coerce.number().positive(),
  paymentMethod: z.enum(['cash', 'card', 'bank_transfer', 'upi', 'online']).default('cash'),
  reference: text(80).optional(),
  description: text(300).optional(),
  transactionDate: optDate,
});

export const transactionQuerySchema = z.strictObject({
  ...paging,
  type: z.enum(['income', 'expense', 'refund']).optional(),
  category: z.enum(TRANSACTION_CATEGORIES).optional(),
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
});

// Infrastructure
export const buildingCreateSchema = z.strictObject({
  name,
  buildingType: z.enum(['academic', 'administrative', 'hostel', 'library', 'sports', 'utility', 'other']).default('academic'),
  totalFloors: z.coerce.number().int().min(1).max(100).default(1),
  totalAreaSqM: z.coerce.number().min(0).optional(),
  constructionDetails: text(400).optional(),
  condition: z.enum(['good', 'fair', 'needs_repair', 'critical']).default('good'),
  lastInspectionDate: optDate,
  nextInspectionDate: optDate,
});
export const buildingUpdateSchema = buildingCreateSchema.partial();

export const floorCreateSchema = z.strictObject({
  buildingId: objectId,
  floorNumber: z.coerce.number().int().min(-5).max(100),
  name: text(80).optional(),
  totalRooms: z.coerce.number().int().min(0).default(0),
  condition: z.enum(['good', 'fair', 'needs_repair', 'critical']).default('good'),
});

export const roomCreateSchema = z.strictObject({
  buildingId: objectId,
  floorId: objectId,
  roomNumber: text(30).min(1),
  roomType: z.enum(ROOM_TYPES).default('classroom'),
  capacity: z.coerce.number().int().min(0).max(2000).default(30),
  departmentId: optId,
  classId: optId,
  assignedStaffId: optId,
  occupancyStatus: z.enum(['available', 'occupied', 'under_maintenance']).default('available'),
  condition: z.enum(['good', 'fair', 'needs_repair', 'critical']).default('good'),
});
export const roomUpdateSchema = roomCreateSchema.partial();

// Assets
export const assetCreateSchema = z.strictObject({
  name,
  group: z.enum(ASSET_GROUPS).default('furniture'),
  category: text(80).min(2),
  brand: text(80).optional(),
  modelNumber: text(80).optional(),
  serialNumber: text(100).optional(),
  purchaseDate: optDate,
  purchasePrice: z.coerce.number().min(0).default(0),
  supplierName: text(120).optional(),
  supplierContact: text(60).optional(),
  warrantyExpiry: optDate,
  buildingId: optId,
  floorId: optId,
  roomId: optId,
  departmentId: optId,
  assignedStaffId: optId,
  condition: z.enum(['new', 'good', 'fair', 'damaged', 'beyond_repair']).default('good'),
  status: z.enum(ASSET_STATUSES).default('available'),
  lastInspectionDate: optDate,
  nextServiceDate: optDate,
});
export const assetUpdateSchema = assetCreateSchema.partial();

export const assetQuerySchema = z.strictObject({
  ...paging,
  search: text(80).optional(),
  group: z.enum(ASSET_GROUPS).optional(),
  status: z.enum(ASSET_STATUSES).optional(),
  roomId: optId,
});

export const assetMaintenanceLogSchema = z.strictObject({
  description: text(300).min(2),
  cost: z.coerce.number().min(0).default(0),
  performedBy: text(100).optional(),
  status: z.enum(ASSET_STATUSES).optional(),
});

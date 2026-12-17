import { z } from 'zod';
import { DOCUMENT_CATEGORIES } from './models/Document.js';
import { safeUrl, text } from './utils/validationRules.js';
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid ID');
const optId = z.union([z.literal(''), z.null(), objectId]).optional().transform((v) => (v === '' ? null : v));
const isoDate = z.coerce.date();

export const announcementSchema = z.strictObject({
  title: text(150).min(2),
  message: text(2000).min(2),
  audience: z.enum(['all', 'staff', 'teachers', 'parents', 'students']).default('all'),
  priority: z.enum(['normal', 'important', 'emergency']).default('normal'),
});

export const notificationSchema = z.strictObject({
  userId: optId,
  targetRole: text(40).optional(),
  channel: z.enum(['in_app', 'email', 'sms', 'whatsapp']).default('in_app'),
  type: z.enum(['fee_reminder', 'attendance_alert', 'exam', 'maintenance', 'emergency', 'general']).default('general'),
  title: text(150).min(2),
  message: text(1000).min(2),
});

export const studentLeaveSchema = z.strictObject({
  startDate: isoDate,
  endDate: isoDate,
  reason: text(300).min(3),
});

export const studentLeaveReviewSchema = z.strictObject({
  status: z.enum(['approved', 'rejected']),
});

export const documentCreateSchema = z.strictObject({
  title: text(150).min(2),
  category: z.enum(DOCUMENT_CATEGORIES),
  entityType: text(40).optional(),
  entityId: optId,
  fileName: text(150).min(1),
  mimeType: text(80).optional(),
  sizeBytes: z.coerce.number().min(0).default(0),
  storageUrl: safeUrl,
  visibility: z.enum(['admin_only', 'staff', 'parents_students']).default('staff'),
});

export const reportQuerySchema = z.strictObject({
  type: z.enum(['students', 'staff', 'attendance', 'fees', 'assets', 'maintenance', 'inventory', 'transport', 'infrastructure']),
  format: z.enum(['json', 'pdf', 'xlsx']).default('json'),
  search: text(80).optional(),
  from: text(20).optional(),
  to: text(20).optional(),
});

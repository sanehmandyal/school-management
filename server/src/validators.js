import { z } from 'zod';
import { ASSIGNABLE_ROLES } from './constants/rbac.js';
import { SCHOOL_STATUSES } from './constants/schoolStatus.js';
import { optional, realEmail, realName, safeUrl, strictPhone, text } from './utils/validationRules.js';

const name = realName();
const email = realEmail;
const phone = strictPhone;

export const password = z
  .string()
  .min(10, 'At least 10 characters')
  .refine((v) => Buffer.byteLength(v) <= 72, 'Too long')
  .refine((v) => /[a-z]/i.test(v) && /\d/.test(v), 'Use letters and numbers');

export const loginSchema = z.strictObject({ email, password: z.string().min(1).max(200) });
export const changePasswordSchema = z.strictObject({ currentPassword: z.string().min(1).max(200), newPassword: password });

const address = z.strictObject({
  line1: text(200).optional(), line2: text(200).optional(), city: text(80).optional(),
  state: text(80).optional(), postalCode: text(20).optional(), country: text(80).optional(),
});

export const newSchoolSchema = z.strictObject({
  school: z.strictObject({ name, email: optional(email), phone: optional(phone), address: address.optional() }),
  principal: z.strictObject({ name, email, phone: optional(phone) }),
});

export const publicRegistrationSchema = z.strictObject({
  school: z.strictObject({ name, email: optional(email), phone, address: address.optional() }),
  principal: z.strictObject({ name, email, phone, password: password.optional() }),
  website_hp: z.literal('').optional(),
});

export const statusActionSchema = z.strictObject({ reason: text(300).optional() });

const count = z.number().int().min(0).max(10_000).nullable().optional();

export const profileSchema = z.strictObject({
  name: name.optional(),
  email: optional(email),
  phone: optional(phone),
  website: optional(safeUrl),
  address: address.optional(),
  vicePrincipal: z.strictObject({ name: text().optional(), phone: optional(phone), email: optional(email) }).optional(),
  registrationNumber: text(60).optional(),
  affiliationNumber: text(60).optional(),
  affiliationBoard: text(100).optional(),
  establishedYear: z.number().int().min(1700).max(new Date().getFullYear()).nullable().optional(),
  academicSession: optional(z.string().regex(/^\d{4}-\d{2,4}$/, 'Use a format like 2026-27')),
  timings: z.strictObject({
    opens: optional(z.string().regex(/^\d{2}:\d{2}$/)),
    closes: optional(z.string().regex(/^\d{2}:\d{2}$/)),
  }).optional(),
  totalBuildings: count,
  totalFloors: count,
  landAreaSqM: z.number().min(0).max(100_000_000).nullable().optional(),
  facilities: z.array(text(60).min(1)).max(50).optional(),
  emergencyContacts: z.array(z.strictObject({ name, relation: text(60).optional(), phone })).max(10).optional(),
});

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid ID');
export const newUserSchema = z.strictObject({
  name,
  email,
  phone: optional(phone),
  role: z.enum(ASSIGNABLE_ROLES),
  linkedStudentIds: z.array(objectId).max(10).optional(),
  studentId: z.union([z.literal(''), z.null(), objectId]).optional().transform((v) => (v === '' ? null : v)),
});
export const userStateSchema = z.strictObject({ isActive: z.boolean() });

const paging = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
};
export const pageQuery = z.strictObject(paging);
export const schoolQuery = z.strictObject({
  ...paging,
  search: text(80).optional(),
  status: z.enum(SCHOOL_STATUSES).optional(),
  sort: z.enum(['-createdAt', 'createdAt', 'name', '-name']).default('-createdAt'),
});
export const userQuery = z.strictObject({ ...paging, search: text(80).optional(), role: z.string().max(40).optional() });

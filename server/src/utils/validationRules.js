import { z } from 'zod';

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', 'tempmail.com', 'guerrillamail.com', '10minutemail.com',
  'yopmail.com', 'throwawaymail.com', 'trashmail.com', 'fakeinbox.com',
  'sharklasers.com', 'getnada.com', 'dispostable.com',
]);

const FAKE_WORDS = new Set([
  'test', 'testing', 'fake', 'dummy', 'asdf', 'qwerty', 'none', 'n/a', 'na',
  'unknown', 'sample', 'demo', 'null', 'undefined', 'admin123', 'xyz', 'abc',
]);

const SEQUENTIAL_RUNS = ['0123456789', '1234567890', '9876543210', '0987654321'];

export function normalizePhone(raw) {
  const trimmed = String(raw || '').trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  return hasPlus ? `+${digits}` : digits;
}

export function isRealPhone(raw) {
  const normalized = normalizePhone(raw);
  const digits = normalized.replace(/^\+/, '');
  if (!/^[1-9]\d{9,14}$/.test(digits)) return false;
  // Reject all identical digits (e.g. 9999999999, 1111111111)
  if (/^(\d)\1+$/.test(digits)) return false;
  // Reject repeated 2-digit patterns (e.g. 1212121212)
  if (/^(\d{2})\1{4,}$/.test(digits)) return false;
  // Reject 8+ sequential ascending/descending digits
  for (const seq of SEQUENTIAL_RUNS) {
    for (let i = 0; i <= seq.length - 8; i++) {
      if (digits.includes(seq.slice(i, i + 8))) return false;
    }
  }
  return true;
}

export function isRealName(raw) {
  const trimmed = String(raw || '').trim();
  if (trimmed.length < 2) return false;
  if (!/[a-zA-Z]{2,}/.test(trimmed)) return false;
  if (/^(.)\1{2,}$/i.test(trimmed.replace(/\s+/g, ''))) return false;
  if (FAKE_WORDS.has(trimmed.toLowerCase())) return false;
  return true;
}

export const text = (max = 120) => z.string().trim().max(max);

export const realName = (max = 120) =>
  text(max).min(2, 'At least 2 characters').refine(isRealName, 'Enter a valid real name');

export const strictPhone = z
  .string()
  .trim()
  .max(24)
  .refine(isRealPhone, 'Enter a valid 10–15 digit phone number (fake or repeated numbers are not allowed)')
  .transform(normalizePhone);

export const realEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email'))
  .refine((v) => !DISPOSABLE_DOMAINS.has(v.split('@')[1]), 'Disposable email addresses are not allowed');

export const safeUrl = z
  .url({ protocol: /^https?$/, error: 'Enter a valid http(s) URL' })
  .max(500);

export const optional = (schema) => z.union([z.literal(''), schema]).optional();

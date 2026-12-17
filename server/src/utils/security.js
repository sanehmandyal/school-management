import { randomBytes, randomInt, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const hashPassword = (plain) => bcrypt.hash(plain, 12);
export const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);
// Compared against when the email is unknown, so response time does not reveal it.
export const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

export function temporaryPassword() {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789'];
  const all = sets.join('');
  const chars = sets.map((s) => s[randomInt(s.length)]);
  while (chars.length < 14) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export const newRefreshToken = () => randomBytes(48).toString('base64url');
export const sha256 = (value) => createHash('sha256').update(value).digest('hex');

export const signAccessToken = ({ userId, family }) =>
  jwt.sign({ sid: family }, env.jwtSecret, { subject: String(userId), expiresIn: env.accessTtlSeconds, algorithm: 'HS256' });

export const verifyAccessToken = (token) => jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });

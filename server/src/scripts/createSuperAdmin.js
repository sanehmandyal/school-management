// Usage: SUPER_ADMIN_EMAIL=... SUPER_ADMIN_PASSWORD=... npm run create-super-admin
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { connectDatabase } from '../config/db.js';
import { User } from '../models/index.js';
import { hashPassword } from '../utils/security.js';
import { password as passwordRule } from '../validators.js';

const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.SUPER_ADMIN_PASSWORD;
if (!email || !passwordRule.safeParse(password).success) {
  console.error('Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD (10+ characters, letters and numbers).');
  process.exit(1);
}

await connectDatabase(env.mongoUri);
if (await User.exists({ email }).setOptions({ crossTenant: true })) {
  console.log('An account with that email already exists; nothing changed.');
} else {
  await User.create({
    name: process.env.SUPER_ADMIN_NAME || 'Super Admin',
    email,
    role: 'super_admin',
    passwordHash: await hashPassword(password),
    mustChangePassword: false,
  });
  console.log(`Super admin ${email} created.`);
}
await mongoose.disconnect();

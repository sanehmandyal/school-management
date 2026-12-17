import mongoose from 'mongoose';
import * as models from '../models/index.js';
import { PERMISSIONS, ROLES } from '../constants/rbac.js';

export async function connectDatabase(uri) {
  if (!uri) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  // Build indexes before serving: uniqueness rules depend on them.
  await Promise.all(Object.values(models).map((m) => m.init()));
  await syncRoles();
}

export async function syncRoles() {
  await Promise.all([
    ...Object.entries(PERMISSIONS).map(([key, description]) =>
      models.Permission.updateOne({ key }, { description }, { upsert: true })
    ),
    ...Object.entries(ROLES).map(([key, role]) => models.Role.updateOne({ key }, role, { upsert: true })),
  ]);
}

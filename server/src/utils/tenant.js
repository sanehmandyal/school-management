import mongoose from 'mongoose';
import { Counter } from '../models/index.js';
import { AppError, notFound } from './errors.js';

export async function nextTenantCode(schoolId, key, prefix, { withYear = false, pad = 4, session } = {}) {
  const year = new Date().getFullYear();
  const counterId = withYear ? `${key}-${schoolId}-${year}` : `${key}-${schoolId}`;
  const counter = await Counter.findOneAndUpdate(
    { _id: counterId },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session }
  );
  const num = String(counter.seq).padStart(pad, '0');
  return withYear ? `${prefix}-${year}-${num}` : `${prefix}-${num}`;
}

export async function ensureSameSchool(Model, id, schoolId, label) {
  if (!id) return null;
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_REFERENCE', `${label} is invalid`);
  }
  const doc = await Model.findOne({ _id: id, schoolId }).select('_id').lean();
  if (!doc) {
    throw new AppError(400, 'INVALID_REFERENCE', `${label} was not found in this school`);
  }
  return doc._id;
}

export async function loadTenantDoc(Model, id, schoolId, label) {
  const doc = mongoose.isValidObjectId(id) ? await Model.findOne({ _id: id, schoolId }) : null;
  if (!doc) throw notFound(label);
  return doc;
}

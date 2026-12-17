import { AuditLog } from '../models/index.js';

export const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const pageResult = (items, total, { page, limit }) => ({
  items,
  total,
  page,
  pages: Math.max(1, Math.ceil(total / limit)),
});

export async function audit(req, action, { schoolId = null, actor = req.user, targetType, targetId, meta, session } = {}) {
  await AuditLog.create(
    [{ schoolId, actorId: actor?._id ?? null, actorName: actor?.name, action, targetType, targetId: targetId && String(targetId), meta, ip: req.ip }],
    { session }
  );
}

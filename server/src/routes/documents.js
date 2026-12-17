import { Router } from 'express';
import { Document } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { documentCreateSchema } from '../validatorsPhase5.js';
import { forbidden } from '../utils/errors.js';
import { audit, escapeRegex } from '../utils/http.js';
import { loadTenantDoc, nextTenantCode } from '../utils/tenant.js';

export const documentsRouter = Router();

documentsRouter.get('/', requirePermission('school:documents:read'), async (req, res) => {
  const filter = { schoolId: req.schoolId };
  if (req.query.category) filter.category = String(req.query.category);
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(String(req.query.search)), 'i');
    filter.$or = [{ title: rx }, { fileName: rx }, { docCode: rx }];
  }
  if (!['principal', 'vice_principal', 'school_admin'].includes(req.user.role)) {
    filter.visibility = { $in: ['staff', 'parents_students'] };
  }
  const items = await Document.find(filter)
    .populate({ path: 'uploadedBy', select: 'name role', match: { schoolId: req.schoolId } })
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();
  res.json({ items });
});

documentsRouter.post('/', requirePermission('school:documents:write'), validate(documentCreateSchema), async (req, res) => {
  const docCode = await nextTenantCode(req.schoolId, 'document', 'DOC', { withYear: true });
  const document = await Document.create({
    ...req.input,
    schoolId: req.schoolId,
    docCode,
    uploadedBy: req.user._id,
  });
  await audit(req, 'document.created', { schoolId: req.schoolId, targetType: 'Document', targetId: document._id });
  res.status(201).json({ document });
});

documentsRouter.delete('/:id', requirePermission('school:documents:write'), async (req, res) => {
  const doc = await loadTenantDoc(Document, req.params.id, req.schoolId, 'Document');
  if (doc.visibility === 'admin_only' && !['principal', 'vice_principal', 'school_admin'].includes(req.user.role)) {
    throw forbidden('Only school administrators can delete admin-only documents');
  }
  await Document.deleteOne({ _id: doc._id, schoolId: req.schoolId });
  res.json({ deleted: true });
});

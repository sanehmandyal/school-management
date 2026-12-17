import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

export const DOCUMENT_CATEGORIES = [
  'school_certificate', 'staff_document', 'student_document', 'purchase_invoice',
  'equipment_warranty', 'building_document', 'inspection_report', 'maintenance_document', 'financial_document',
];

const documentSchema = new Schema(
  {
    schoolId: schoolIdField,
    docCode: { type: String, required: true, immutable: true },
    title: { type: String, required: true, trim: true },
    category: { type: String, enum: DOCUMENT_CATEGORIES, required: true },
    entityType: String,
    entityId: Schema.Types.ObjectId,
    fileName: { type: String, required: true },
    mimeType: String,
    sizeBytes: { type: Number, default: 0 },
    storageUrl: { type: String, required: true },
    visibility: { type: String, enum: ['admin_only', 'staff', 'parents_students'], default: 'staff' },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);
documentSchema.index({ schoolId: 1, docCode: 1 }, { unique: true });
documentSchema.index({ schoolId: 1, category: 1, createdAt: -1 });
documentSchema.plugin(tenantGuard);

export const Document = mongoose.model('Document', documentSchema);

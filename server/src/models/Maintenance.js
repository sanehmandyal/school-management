import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

export const MAINTENANCE_CATEGORIES = [
  'furniture', 'fan', 'ac', 'electrical', 'plumbing', 'water_leakage',
  'equipment', 'building', 'laboratory', 'cleaning', 'other',
];
export const MAINTENANCE_STATUSES = ['pending', 'approved', 'assigned', 'in_progress', 'completed', 'rejected'];

const maintenanceRequestSchema = new Schema(
  {
    schoolId: schoolIdField,
    requestCode: { type: String, required: true, immutable: true },
    category: { type: String, enum: MAINTENANCE_CATEGORIES, required: true },
    buildingId: { type: Schema.Types.ObjectId, ref: 'Building', default: null },
    floorId: { type: Schema.Types.ObjectId, ref: 'Floor', default: null },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    assetId: { type: Schema.Types.ObjectId, ref: 'Asset', default: null },
    description: { type: String, required: true, trim: true },
    priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
    reportedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    assignedTechnicianId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },
    expectedCompletionDate: Date,
    completedAt: Date,
    status: { type: String, enum: MAINTENANCE_STATUSES, default: 'pending', index: true },
    repairCost: { type: Number, min: 0, default: 0 },
    completionDetails: String,
  },
  { timestamps: true }
);
maintenanceRequestSchema.index({ schoolId: 1, requestCode: 1 }, { unique: true });
maintenanceRequestSchema.index({ schoolId: 1, status: 1, createdAt: -1 });
maintenanceRequestSchema.plugin(tenantGuard);

export const MaintenanceRequest = mongoose.model('MaintenanceRequest', maintenanceRequestSchema);

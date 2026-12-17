import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

export const SAFETY_AREAS = [
  'cleanliness', 'garden', 'playground', 'drinking_water', 'washroom_hygiene',
  'waste_management', 'fire_safety', 'cctv_security', 'emergency_exits', 'first_aid',
];

const safetyInspectionSchema = new Schema(
  {
    schoolId: schoolIdField,
    inspectionCode: { type: String, required: true, immutable: true },
    area: { type: String, enum: SAFETY_AREAS, required: true },
    buildingId: { type: Schema.Types.ObjectId, ref: 'Building', default: null },
    inspectorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    inspectionDate: { type: Date, default: Date.now },
    score: { type: Number, min: 0, max: 100, default: 100 },
    status: { type: String, enum: ['compliant', 'needs_attention', 'critical'], default: 'compliant' },
    findings: String,
    actionRequired: String,
  },
  { timestamps: true }
);
safetyInspectionSchema.index({ schoolId: 1, inspectionCode: 1 }, { unique: true });
safetyInspectionSchema.index({ schoolId: 1, area: 1, inspectionDate: -1 });
safetyInspectionSchema.plugin(tenantGuard);

export const SafetyInspection = mongoose.model('SafetyInspection', safetyInspectionSchema);

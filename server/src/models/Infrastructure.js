import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

export const ROOM_TYPES = [
  'classroom', 'laboratory', 'computer_lab', 'library', 'staff_room',
  'principal_office', 'admin_office', 'medical_room', 'activity_room',
  'examination_room', 'storage_room', 'washroom', 'conference_room',
];

const buildingSchema = new Schema(
  {
    schoolId: schoolIdField,
    buildingCode: { type: String, required: true, immutable: true },
    name: { type: String, required: true, trim: true },
    buildingType: { type: String, enum: ['academic', 'administrative', 'hostel', 'library', 'sports', 'utility', 'other'], default: 'academic' },
    totalFloors: { type: Number, min: 1, default: 1 },
    totalAreaSqM: { type: Number, min: 0 },
    constructionDetails: String,
    condition: { type: String, enum: ['good', 'fair', 'needs_repair', 'critical'], default: 'good' },
    lastInspectionDate: Date,
    nextInspectionDate: Date,
  },
  { timestamps: true }
);
buildingSchema.index({ schoolId: 1, buildingCode: 1 }, { unique: true });
buildingSchema.index({ schoolId: 1, name: 1 }, { unique: true });
buildingSchema.plugin(tenantGuard);

const floorSchema = new Schema(
  {
    schoolId: schoolIdField,
    floorCode: { type: String, required: true, immutable: true },
    buildingId: { type: Schema.Types.ObjectId, ref: 'Building', required: true },
    floorNumber: { type: Number, required: true },
    name: String,
    totalRooms: { type: Number, min: 0, default: 0 },
    condition: { type: String, enum: ['good', 'fair', 'needs_repair', 'critical'], default: 'good' },
  },
  { timestamps: true }
);
floorSchema.index({ schoolId: 1, floorCode: 1 }, { unique: true });
floorSchema.index({ schoolId: 1, buildingId: 1, floorNumber: 1 }, { unique: true });
floorSchema.plugin(tenantGuard);

const roomSchema = new Schema(
  {
    schoolId: schoolIdField,
    roomCode: { type: String, required: true, immutable: true },
    buildingId: { type: Schema.Types.ObjectId, ref: 'Building', required: true },
    floorId: { type: Schema.Types.ObjectId, ref: 'Floor', required: true },
    roomNumber: { type: String, required: true, trim: true },
    roomType: { type: String, enum: ROOM_TYPES, default: 'classroom', index: true },
    capacity: { type: Number, min: 0, default: 30 },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    classId: { type: Schema.Types.ObjectId, ref: 'SchoolClass', default: null },
    assignedStaffId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },
    occupancyStatus: { type: String, enum: ['available', 'occupied', 'under_maintenance'], default: 'available' },
    condition: { type: String, enum: ['good', 'fair', 'needs_repair', 'critical'], default: 'good' },
  },
  { timestamps: true }
);
roomSchema.index({ schoolId: 1, roomCode: 1 }, { unique: true });
roomSchema.index({ schoolId: 1, buildingId: 1, roomNumber: 1 }, { unique: true });
roomSchema.plugin(tenantGuard);

export const Building = mongoose.model('Building', buildingSchema);
export const Floor = mongoose.model('Floor', floorSchema);
export const Room = mongoose.model('Room', roomSchema);

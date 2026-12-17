import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

export const ASSET_GROUPS = ['furniture', 'electrical_appliance', 'other'];
export const ASSET_STATUSES = ['active', 'available', 'under_maintenance', 'damaged', 'out_of_service', 'disposed'];

const assetSchema = new Schema(
  {
    schoolId: schoolIdField,
    assetCode: { type: String, required: true, immutable: true },
    barcodeValue: { type: String, required: true, immutable: true },
    name: { type: String, required: true, trim: true },
    group: { type: String, enum: ASSET_GROUPS, required: true, default: 'furniture' },
    category: { type: String, required: true, trim: true },
    brand: String,
    modelNumber: String,
    serialNumber: String,
    purchaseDate: Date,
    purchasePrice: { type: Number, min: 0, default: 0 },
    supplierName: String,
    supplierContact: String,
    warrantyExpiry: Date,
    buildingId: { type: Schema.Types.ObjectId, ref: 'Building', default: null },
    floorId: { type: Schema.Types.ObjectId, ref: 'Floor', default: null },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    assignedStaffId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },
    condition: { type: String, enum: ['new', 'good', 'fair', 'damaged', 'beyond_repair'], default: 'good' },
    status: { type: String, enum: ASSET_STATUSES, default: 'available', index: true },
    lastInspectionDate: Date,
    nextServiceDate: Date,
    maintenanceHistory: [
      {
        _id: false,
        date: { type: Date, default: Date.now },
        description: String,
        cost: { type: Number, min: 0, default: 0 },
        performedBy: String,
        status: String,
      },
    ],
  },
  { timestamps: true }
);
assetSchema.index({ schoolId: 1, assetCode: 1 }, { unique: true });
assetSchema.index({ schoolId: 1, group: 1, status: 1 });
assetSchema.index({ schoolId: 1, roomId: 1 });
assetSchema.plugin(tenantGuard);

const assetAssignmentSchema = new Schema(
  {
    schoolId: schoolIdField,
    assetId: { type: Schema.Types.ObjectId, ref: 'Asset', required: true },
    assignedStaffId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', default: null },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', default: null },
    assignedAt: { type: Date, default: Date.now },
    returnedAt: { type: Date, default: null },
    notes: String,
  },
  { timestamps: true }
);
assetAssignmentSchema.index({ schoolId: 1, assetId: 1, assignedAt: -1 });
assetAssignmentSchema.plugin(tenantGuard);

export const Asset = mongoose.model('Asset', assetSchema);
export const AssetAssignment = mongoose.model('AssetAssignment', assetAssignmentSchema);

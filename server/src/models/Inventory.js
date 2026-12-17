import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

export const INVENTORY_CATEGORIES = [
  'stationery', 'cleaning', 'laboratory', 'sports', 'electrical', 'maintenance', 'office', 'other',
];

const supplierSchema = new Schema(
  {
    schoolId: schoolIdField,
    name: { type: String, required: true, trim: true },
    contactPerson: String,
    phone: String,
    email: { type: String, lowercase: true, trim: true },
    address: String,
    category: String,
  },
  { timestamps: true }
);
supplierSchema.index({ schoolId: 1, name: 1 });
supplierSchema.plugin(tenantGuard);

const inventorySchema = new Schema(
  {
    schoolId: schoolIdField,
    itemCode: { type: String, required: true, immutable: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: INVENTORY_CATEGORIES, default: 'other' },
    unit: { type: String, default: 'pcs' },
    quantity: { type: Number, min: 0, default: 0 },
    reorderLevel: { type: Number, min: 0, default: 10 },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null },
    location: String,
    history: [
      {
        _id: false,
        type: { type: String, enum: ['entry', 'issue', 'return'], required: true },
        quantity: { type: Number, min: 1, required: true },
        date: { type: Date, default: Date.now },
        staffId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },
        notes: String,
        recordedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      },
    ],
  },
  { timestamps: true }
);
inventorySchema.index({ schoolId: 1, itemCode: 1 }, { unique: true });
inventorySchema.index({ schoolId: 1, category: 1 });
inventorySchema.plugin(tenantGuard);

const purchaseSchema = new Schema(
  {
    schoolId: schoolIdField,
    purchaseCode: { type: String, required: true, immutable: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true },
    items: [
      {
        _id: false,
        itemId: { type: Schema.Types.ObjectId, ref: 'InventoryItem', default: null },
        name: { type: String, required: true },
        quantity: { type: Number, min: 1, required: true },
        unitPrice: { type: Number, min: 0, required: true },
      },
    ],
    totalAmount: { type: Number, min: 0, required: true },
    invoiceNumber: String,
    purchaseDate: { type: Date, default: Date.now },
    status: { type: String, enum: ['ordered', 'received', 'cancelled'], default: 'ordered' },
  },
  { timestamps: true }
);
purchaseSchema.index({ schoolId: 1, purchaseCode: 1 }, { unique: true });
purchaseSchema.plugin(tenantGuard);

export const Supplier = mongoose.model('Supplier', supplierSchema);
export const InventoryItem = mongoose.model('InventoryItem', inventorySchema);
export const Purchase = mongoose.model('Purchase', purchaseSchema);

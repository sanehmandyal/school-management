import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

export const FEE_TYPES = ['admission', 'tuition', 'transport', 'examination', 'activity', 'other'];
export const TRANSACTION_CATEGORIES = ['fee_payment', 'salary', 'utility', 'maintenance', 'purchase', 'refund', 'other'];

const feeSchema = new Schema(
  {
    schoolId: schoolIdField,
    feeCode: { type: String, required: true, immutable: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
    sessionId: { type: Schema.Types.ObjectId, ref: 'AcademicSession', default: null },
    feeType: { type: String, enum: FEE_TYPES, required: true },
    title: { type: String, required: true, trim: true },
    month: String, // YYYY-MM
    amount: { type: Number, min: 0, required: true },
    concession: { type: Number, min: 0, default: 0 },
    lateFee: { type: Number, min: 0, default: 0 },
    paidAmount: { type: Number, min: 0, default: 0 },
    dueDate: { type: Date, required: true },
    status: { type: String, enum: ['pending', 'partial', 'paid', 'refunded'], default: 'pending', index: true },
    remarks: String,
  },
  { timestamps: true }
);
feeSchema.index({ schoolId: 1, feeCode: 1 }, { unique: true });
feeSchema.index({ schoolId: 1, studentId: 1, status: 1 });
feeSchema.plugin(tenantGuard);

const transactionSchema = new Schema(
  {
    schoolId: schoolIdField,
    receiptNumber: { type: String, required: true, immutable: true },
    type: { type: String, enum: ['income', 'expense', 'refund'], required: true, index: true },
    category: { type: String, enum: TRANSACTION_CATEGORIES, required: true },
    feeId: { type: Schema.Types.ObjectId, ref: 'Fee', default: null },
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', default: null },
    amount: { type: Number, min: 0, required: true },
    paymentMethod: { type: String, enum: ['cash', 'card', 'bank_transfer', 'upi', 'online'], default: 'cash' },
    reference: String,
    description: String,
    transactionDate: { type: Date, default: Date.now, index: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);
transactionSchema.index({ schoolId: 1, receiptNumber: 1 }, { unique: true });
transactionSchema.index({ schoolId: 1, type: 1, transactionDate: -1 });
transactionSchema.plugin(tenantGuard);

export const Fee = mongoose.model('Fee', feeSchema);
export const Transaction = mongoose.model('Transaction', transactionSchema);

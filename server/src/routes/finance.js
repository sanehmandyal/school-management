import { Router } from 'express';
import mongoose from 'mongoose';
import { AcademicSession, Fee, Student, Transaction } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  feeCreateSchema, feePaymentSchema, feeQuerySchema,
  feeRefundSchema, transactionCreateSchema, transactionQuerySchema,
} from '../validatorsPhase3.js';
import { AppError } from '../utils/errors.js';
import { audit, pageResult } from '../utils/http.js';
import { ensureSameSchool, loadTenantDoc, nextTenantCode } from '../utils/tenant.js';

export const financeRouter = Router();

const netDue = (fee) => Math.max(0, fee.amount - (fee.concession || 0) + (fee.lateFee || 0));

financeRouter.get('/fees', requirePermission('school:fees:read'), validate(feeQuerySchema, 'query'), async (req, res) => {
  const { page, limit, studentId, feeType, status } = req.input;
  const filter = { schoolId: req.schoolId };
  if (studentId) filter.studentId = studentId;
  if (feeType) filter.feeType = feeType;
  if (status) filter.status = status;

  const [items, total] = await Promise.all([
    Fee.find(filter)
      .populate({ path: 'studentId', select: 'fullName studentCode admissionNumber', match: { schoolId: req.schoolId } })
      .populate({ path: 'sessionId', select: 'name', match: { schoolId: req.schoolId } })
      .sort({ dueDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Fee.countDocuments(filter),
  ]);
  res.json(pageResult(items, total, req.input));
});

financeRouter.post('/fees', requirePermission('school:fees:write'), validate(feeCreateSchema), async (req, res) => {
  await Promise.all([
    ensureSameSchool(Student, req.input.studentId, req.schoolId, 'Student'),
    ensureSameSchool(AcademicSession, req.input.sessionId, req.schoolId, 'Academic session'),
  ]);
  const feeCode = await nextTenantCode(req.schoolId, 'fee', 'FEE', { withYear: true });
  const fee = await Fee.create({ ...req.input, schoolId: req.schoolId, feeCode });
  await audit(req, 'fee.created', { schoolId: req.schoolId, targetType: 'Fee', targetId: fee._id, meta: { feeCode, amount: fee.amount } });
  res.status(201).json({ fee });
});

financeRouter.post('/fees/:id/pay', requirePermission('school:fees:write'), validate(feePaymentSchema), async (req, res) => {
  const fee = await loadTenantDoc(Fee, req.params.id, req.schoolId, 'Fee');
  if (fee.status === 'refunded') throw new AppError(409, 'FEE_REFUNDED', 'Refunded fees cannot accept payments');

  const due = netDue(fee);
  const remaining = Math.max(0, due - fee.paidAmount);
  if (remaining <= 0) throw new AppError(409, 'ALREADY_PAID', 'This fee is already paid in full');
  if (req.input.amount > remaining) throw new AppError(400, 'OVERPAYMENT', `Maximum payable amount is ${remaining}`);

  const result = await mongoose.connection.transaction(async (session) => {
    const receiptNumber = await nextTenantCode(req.schoolId, 'receipt', 'RCPT', { withYear: true, session });
    fee.paidAmount += req.input.amount;
    fee.status = fee.paidAmount >= due ? 'paid' : 'partial';
    await fee.save({ session });

    const [tx] = await Transaction.create([{
      schoolId: req.schoolId,
      receiptNumber,
      type: 'income',
      category: 'fee_payment',
      feeId: fee._id,
      studentId: fee.studentId,
      amount: req.input.amount,
      paymentMethod: req.input.paymentMethod,
      reference: req.input.reference,
      description: req.input.remarks || `Payment for ${fee.title} (${fee.feeCode})`,
      recordedBy: req.user._id,
    }], { session });

    await audit(req, 'fee.payment_recorded', {
      schoolId: req.schoolId,
      targetType: 'Fee',
      targetId: fee._id,
      meta: { receiptNumber, amount: req.input.amount, status: fee.status },
      session,
    });
    return { fee, transaction: tx };
  });

  res.json(result);
});

financeRouter.post('/fees/:id/refund', requirePermission('school:fees:write'), validate(feeRefundSchema), async (req, res) => {
  const fee = await loadTenantDoc(Fee, req.params.id, req.schoolId, 'Fee');
  if (req.input.amount > fee.paidAmount) {
    throw new AppError(400, 'INVALID_REFUND', `Cannot refund more than paid amount (${fee.paidAmount})`);
  }
  const result = await mongoose.connection.transaction(async (session) => {
    const receiptNumber = await nextTenantCode(req.schoolId, 'receipt', 'RCPT', { withYear: true, session });
    fee.paidAmount -= req.input.amount;
    fee.status = fee.paidAmount === 0 ? 'refunded' : 'partial';
    await fee.save({ session });

    const [tx] = await Transaction.create([{
      schoolId: req.schoolId,
      receiptNumber,
      type: 'refund',
      category: 'refund',
      feeId: fee._id,
      studentId: fee.studentId,
      amount: req.input.amount,
      description: req.input.reason || `Refund for ${fee.feeCode}`,
      recordedBy: req.user._id,
    }], { session });

    await audit(req, 'fee.refunded', {
      schoolId: req.schoolId,
      targetType: 'Fee',
      targetId: fee._id,
      meta: { receiptNumber, amount: req.input.amount },
      session,
    });
    return { fee, transaction: tx };
  });
  res.json(result);
});

financeRouter.get('/transactions', requirePermission('school:finance:read'), validate(transactionQuerySchema, 'query'), async (req, res) => {
  const { page, limit, type, category, month } = req.input;
  const filter = { schoolId: req.schoolId };
  if (type) filter.type = type;
  if (category) filter.category = category;
  if (month) {
    const start = new Date(`${month}-01T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    filter.transactionDate = { $gte: start, $lt: end };
  }
  const [items, total, totalsByType] = await Promise.all([
    Transaction.find(filter)
      .populate({ path: 'studentId', select: 'fullName studentCode', match: { schoolId: req.schoolId } })
      .sort({ transactionDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Transaction.countDocuments(filter),
    Transaction.aggregate([
      { $match: { schoolId: req.schoolId } },
      { $group: { _id: '$type', total: { $sum: '$amount' } } },
    ]),
  ]);
  const summary = { income: 0, expense: 0, refund: 0 };
  for (const row of totalsByType) summary[row._id] = row.total;
  summary.netBalance = summary.income - summary.expense - summary.refund;
  res.json({ ...pageResult(items, total, req.input), summary });
});

financeRouter.post('/transactions', requirePermission('school:finance:write'), validate(transactionCreateSchema), async (req, res) => {
  const receiptNumber = await nextTenantCode(req.schoolId, 'receipt', 'RCPT', { withYear: true });
  const tx = await Transaction.create({
    ...req.input,
    schoolId: req.schoolId,
    receiptNumber,
    transactionDate: req.input.transactionDate ?? new Date(),
    recordedBy: req.user._id,
  });
  await audit(req, 'finance.transaction_created', {
    schoolId: req.schoolId,
    targetType: 'Transaction',
    targetId: tx._id,
    meta: { type: tx.type, category: tx.category, amount: tx.amount },
  });
  res.status(201).json({ transaction: tx });
});

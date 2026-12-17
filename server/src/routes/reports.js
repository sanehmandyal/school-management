import { Router } from 'express';
import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import {
  Asset, Attendance, Fee, InventoryItem, MaintenanceRequest,
  Room, Staff, Student, Vehicle,
} from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { reportQuerySchema } from '../validatorsPhase5.js';

export const reportsRouter = Router();

async function buildReportData(schoolId, { type, from, to }) {
  const dateRange = {};
  if (from) dateRange.$gte = new Date(from);
  if (to) dateRange.$lte = new Date(to);

  if (type === 'students') {
    const rows = await Student.find({ schoolId }).populate({ path: 'classId', select: 'name', match: { schoolId } }).sort({ fullName: 1 }).limit(500).lean();
    return {
      title: 'Students Report',
      columns: ['Code', 'Admission No', 'Full Name', 'Class', 'Status'],
      rows: rows.map((r) => [r.studentCode, r.admissionNumber, r.fullName, r.classId?.name || '—', r.status]),
    };
  }
  if (type === 'staff') {
    const rows = await Staff.find({ schoolId }).sort({ name: 1 }).limit(500).lean();
    return {
      title: 'Staff Report',
      columns: ['Employee ID', 'Name', 'Category', 'Designation', 'Status'],
      rows: rows.map((r) => [r.employeeCode, r.name, r.category, r.designation || '—', r.employmentStatus]),
    };
  }
  if (type === 'attendance') {
    const filter = { schoolId };
    if (from || to) filter.date = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
    const rows = await Attendance.find(filter).sort({ date: -1 }).limit(500).lean();
    return {
      title: 'Attendance Report',
      columns: ['Date', 'Type', 'Status', 'Remarks'],
      rows: rows.map((r) => [r.date, r.subjectType, r.status, r.remarks || '—']),
    };
  }
  if (type === 'fees') {
    const filter = { schoolId };
    if (Object.keys(dateRange).length) filter.dueDate = dateRange;
    const rows = await Fee.find(filter).populate({ path: 'studentId', select: 'fullName studentCode', match: { schoolId } }).sort({ dueDate: -1 }).limit(500).lean();
    return {
      title: 'Fee Collection & Pending Report',
      columns: ['Fee Code', 'Student', 'Title', 'Amount', 'Paid', 'Status'],
      rows: rows.map((r) => [r.feeCode, r.studentId?.fullName || '—', r.title, r.amount, r.paidAmount, r.status]),
    };
  }
  if (type === 'assets') {
    const rows = await Asset.find({ schoolId }).sort({ assetCode: 1 }).limit(500).lean();
    return {
      title: 'Assets Report',
      columns: ['Asset Code', 'Name', 'Group', 'Category', 'Condition', 'Status'],
      rows: rows.map((r) => [r.assetCode, r.name, r.group, r.category, r.condition, r.status]),
    };
  }
  if (type === 'maintenance') {
    const rows = await MaintenanceRequest.find({ schoolId }).sort({ createdAt: -1 }).limit(500).lean();
    return {
      title: 'Maintenance Report',
      columns: ['Request Code', 'Category', 'Priority', 'Status', 'Repair Cost'],
      rows: rows.map((r) => [r.requestCode, r.category, r.priority, r.status, r.repairCost ?? 0]),
    };
  }
  if (type === 'inventory') {
    const rows = await InventoryItem.find({ schoolId }).sort({ name: 1 }).limit(500).lean();
    return {
      title: 'Inventory Report',
      columns: ['Item Code', 'Name', 'Category', 'Quantity', 'Unit', 'Reorder Level'],
      rows: rows.map((r) => [r.itemCode, r.name, r.category, r.quantity, r.unit, r.reorderLevel]),
    };
  }
  if (type === 'transport') {
    const rows = await Vehicle.find({ schoolId }).sort({ vehicleCode: 1 }).limit(500).lean();
    return {
      title: 'Transport Fleet Report',
      columns: ['Code', 'Reg No', 'Model', 'Capacity', 'Status'],
      rows: rows.map((r) => [r.vehicleCode, r.registrationNumber, r.model || '—', r.capacity, r.status]),
    };
  }
  const rows = await Room.find({ schoolId }).populate({ path: 'buildingId', select: 'name', match: { schoolId } }).sort({ roomNumber: 1 }).limit(500).lean();
  return {
    title: 'Infrastructure & Rooms Report',
    columns: ['Room Code', 'Building', 'Room #', 'Type', 'Capacity', 'Status'],
    rows: rows.map((r) => [r.roomCode, r.buildingId?.name || '—', r.roomNumber, r.roomType, r.capacity, r.occupancyStatus]),
  };
}

reportsRouter.get('/', requirePermission('school:reports:read'), validate(reportQuerySchema, 'query'), async (req, res) => {
  const report = await buildReportData(req.schoolId, req.input);

  if (req.input.format === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(report.title.slice(0, 31));
    ws.addRow(report.columns);
    for (const row of report.rows) ws.addRow(row);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${req.input.type}-report.xlsx"`);
    await wb.xlsx.write(res);
    return res.end();
  }

  if (req.input.format === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${req.input.type}-report.pdf"`);
    const doc = new PDFDocument({ margin: 40 });
    doc.pipe(res);
    doc.fontSize(16).text(`${req.school.name} — ${report.title}`);
    doc.fontSize(10).text(`Generated: ${new Date().toISOString().slice(0, 10)}`);
    doc.moveDown();
    doc.fontSize(10).text(report.columns.join(' | '));
    doc.moveDown(0.5);
    for (const row of report.rows.slice(0, 100)) {
      doc.text(row.map((c) => String(c ?? '')).join(' | '));
    }
    doc.end();
    return undefined;
  }

  return res.json(report);
});

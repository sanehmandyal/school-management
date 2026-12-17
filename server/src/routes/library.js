import { Router } from 'express';
import mongoose from 'mongoose';
import { BookIssue, LibraryBook, Staff, Student } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { bookCreateSchema, bookIssueSchema, bookReturnSchema } from '../validatorsPhase4.js';
import { AppError } from '../utils/errors.js';
import { audit, escapeRegex } from '../utils/http.js';
import { ensureSameSchool, loadTenantDoc, nextTenantCode } from '../utils/tenant.js';

export const libraryRouter = Router();
const read = requirePermission('school:library:read');
const write = requirePermission('school:library:write');

libraryRouter.get('/books', read, async (req, res) => {
  const filter = { schoolId: req.schoolId };
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(String(req.query.search)), 'i');
    filter.$or = [{ title: rx }, { author: rx }, { isbn: rx }, { bookCode: rx }];
  }
  const items = await LibraryBook.find(filter).sort({ title: 1 }).limit(200).lean();
  res.json({ items });
});

libraryRouter.post('/books', write, validate(bookCreateSchema), async (req, res) => {
  const bookCode = await nextTenantCode(req.schoolId, 'book', 'BK');
  const book = await LibraryBook.create({
    ...req.input,
    schoolId: req.schoolId,
    bookCode,
    availableCopies: req.input.quantity,
  });
  await audit(req, 'library.book_added', { schoolId: req.schoolId, targetType: 'LibraryBook', targetId: book._id });
  res.status(201).json({ book });
});

libraryRouter.get('/issues', read, async (req, res) => {
  const filter = { schoolId: req.schoolId };
  if (req.query.status) filter.status = String(req.query.status);
  const items = await BookIssue.find(filter)
    .populate({ path: 'bookId', select: 'title bookCode author', match: { schoolId: req.schoolId } })
    .populate({ path: 'studentId', select: 'fullName studentCode', match: { schoolId: req.schoolId } })
    .populate({ path: 'staffId', select: 'name employeeCode', match: { schoolId: req.schoolId } })
    .sort({ issuedAt: -1 })
    .limit(200)
    .lean();
  res.json({ items });
});

libraryRouter.post('/issues', write, validate(bookIssueSchema), async (req, res) => {
  if (req.input.borrowerType === 'student') {
    if (!req.input.studentId) throw new AppError(400, 'VALIDATION_FAILED', 'Select a student');
    await ensureSameSchool(Student, req.input.studentId, req.schoolId, 'Student');
  } else {
    if (!req.input.staffId) throw new AppError(400, 'VALIDATION_FAILED', 'Select a staff member');
    await ensureSameSchool(Staff, req.input.staffId, req.schoolId, 'Staff member');
  }
  const book = await loadTenantDoc(LibraryBook, req.input.bookId, req.schoolId, 'Book');
  if (book.availableCopies < 1) throw new AppError(409, 'NO_COPIES', 'No copies available to issue');

  const issue = await mongoose.connection.transaction(async (session) => {
    await LibraryBook.updateOne(
      { _id: book._id, schoolId: req.schoolId, availableCopies: { $gte: 1 } },
      { $inc: { availableCopies: -1 } },
      { session }
    );
    const [created] = await BookIssue.create([{ ...req.input, schoolId: req.schoolId }], { session });
    return created;
  });
  await audit(req, 'library.book_issued', { schoolId: req.schoolId, targetType: 'BookIssue', targetId: issue._id });
  res.status(201).json({ issue });
});

libraryRouter.post('/issues/:id/return', write, validate(bookReturnSchema), async (req, res) => {
  const issue = await loadTenantDoc(BookIssue, req.params.id, req.schoolId, 'Book issue');
  if (issue.status === 'returned') throw new AppError(409, 'ALREADY_RETURNED', 'Book is already returned');

  await mongoose.connection.transaction(async (session) => {
    issue.status = 'returned';
    issue.returnedAt = new Date();
    issue.fineAmount = req.input.fineAmount;
    issue.finePaid = req.input.finePaid;
    await issue.save({ session });
    await LibraryBook.updateOne(
      { _id: issue.bookId, schoolId: req.schoolId },
      { $inc: { availableCopies: 1 } },
      { session }
    );
  });
  await audit(req, 'library.book_returned', { schoolId: req.schoolId, targetType: 'BookIssue', targetId: issue._id });
  res.json({ issue });
});

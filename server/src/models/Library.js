import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

const libraryBookSchema = new Schema(
  {
    schoolId: schoolIdField,
    bookCode: { type: String, required: true, immutable: true },
    title: { type: String, required: true, trim: true },
    author: { type: String, required: true, trim: true },
    isbn: String,
    publisher: String,
    category: { type: String, default: 'General' },
    quantity: { type: Number, min: 1, default: 1 },
    availableCopies: { type: Number, min: 0, default: 1 },
    shelfLocation: String,
  },
  { timestamps: true }
);
libraryBookSchema.index({ schoolId: 1, bookCode: 1 }, { unique: true });
libraryBookSchema.index({ schoolId: 1, title: 1 });
libraryBookSchema.plugin(tenantGuard);

const bookIssueSchema = new Schema(
  {
    schoolId: schoolIdField,
    bookId: { type: Schema.Types.ObjectId, ref: 'LibraryBook', required: true },
    borrowerType: { type: String, enum: ['student', 'staff'], required: true },
    studentId: { type: Schema.Types.ObjectId, ref: 'Student', default: null },
    staffId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },
    issuedAt: { type: Date, default: Date.now },
    dueDate: { type: Date, required: true },
    returnedAt: { type: Date, default: null },
    status: { type: String, enum: ['issued', 'returned', 'overdue'], default: 'issued', index: true },
    fineAmount: { type: Number, min: 0, default: 0 },
    finePaid: { type: Boolean, default: false },
  },
  { timestamps: true }
);
bookIssueSchema.index({ schoolId: 1, bookId: 1, status: 1 });
bookIssueSchema.plugin(tenantGuard);

export const LibraryBook = mongoose.model('LibraryBook', libraryBookSchema);
export const BookIssue = mongoose.model('BookIssue', bookIssueSchema);

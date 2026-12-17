import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, Field, Modal, PageHeader, Skeleton, useFetch, useToast } from '../ui.jsx';

export function LibraryPage() {
  const toast = useToast();
  const canWrite = useSelector((s) => s.auth.user.permissions.includes('school:library:write'));
  const [tab, setTab] = useState('books');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const booksRes = useFetch('/school/library/books');
  const issuesRes = useFetch('/school/library/issues');
  const studentsRes = useFetch('/school/students', { limit: 100 });
  const staffRes = useFetch('/school/staff', { limit: 100 });

  const books = booksRes.data?.items ?? [];
  const issues = issuesRes.data?.items ?? [];
  const students = studentsRes.data?.items ?? [];
  const staffList = staffRes.data?.items ?? [];

  const submit = async (url, body, reloadFn, msg) => {
    setBusy(true);
    try {
      await api.post(url, body);
      toast(msg);
      setModal(null);
      reloadFn();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Library" subtitle="Book catalog, issues, returns & overdue fines">
        {canWrite && tab === 'books' && <button className="btn btn-primary" onClick={() => setModal('book')}>+ Add book</button>}
        {canWrite && tab === 'issues' && <button className="btn btn-primary" onClick={() => setModal('issue')}>+ Issue book</button>}
      </PageHeader>

      <div className="mb-4 flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        <button className={`btn ${tab === 'books' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab('books')}>Catalog</button>
        <button className={`btn ${tab === 'issues' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab('issues')}>Issued & Returns</button>
      </div>

      {tab === 'books' && (
        <div className="card">
          {booksRes.loading ? <Skeleton /> : (
            <DataTable rows={books} empty={{ title: 'No books registered yet' }} columns={[
              { label: 'Code', render: (r) => <span className="font-mono text-xs">{r.bookCode}</span> },
              { label: 'Title', render: (r) => <><p className="font-medium">{r.title}</p><p className="muted">{r.author}</p></> },
              { label: 'Category', render: (r) => r.category },
              { label: 'Copies', render: (r) => `${r.availableCopies} / ${r.quantity}` },
              { label: 'Status', render: (r) => <Badge value={r.availableCopies > 0 ? 'active' : 'suspended'} /> },
            ]} />
          )}
        </div>
      )}

      {tab === 'issues' && (
        <div className="card">
          <DataTable rows={issues} empty={{ title: 'No book issues yet' }} columns={[
            { label: 'Book', render: (r) => r.bookId?.title ?? '—' },
            { label: 'Borrower', render: (r) => r.studentId?.fullName ?? r.staffId?.name ?? '—' },
            { label: 'Due Date', render: (r) => r.dueDate?.slice(0, 10) },
            { label: 'Status', render: (r) => <Badge value={r.status === 'returned' ? 'active' : 'pending'} /> },
            ...(canWrite ? [{
              label: 'Actions',
              render: (r) => r.status !== 'returned' ? (
                <button className="btn btn-ghost text-xs text-indigo-600" onClick={() => submit(`/school/library/issues/${r._id}/return`, {}, () => { issuesRes.reload(); booksRes.reload(); }, 'Book returned')}>Return</button>
              ) : '—',
            }] : []),
          ]} />
        </div>
      )}

      {modal === 'book' && (
        <Modal title="Register book" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submit('/school/library/books', {
              title: f.get('title'), author: f.get('author'), isbn: f.get('isbn'),
              category: f.get('category'), quantity: Number(f.get('quantity') || 1),
            }, booksRes.reload, 'Book added');
          }} className="space-y-3">
            <Field label="Title *" name="title" required />
            <Field label="Author *" name="author" required />
            <Field label="ISBN" name="isbn" />
            <div className="grid grid-cols-2 gap-2">
              <Field label="Category" name="category" defaultValue="General" />
              <Field label="Quantity" name="quantity" type="number" min={1} defaultValue={5} />
            </div>
            <button className="btn btn-primary w-full" disabled={busy}>Register book</button>
          </form>
        </Modal>
      )}

      {modal === 'issue' && (
        <Modal title="Issue book" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            const borrowerType = f.get('borrowerType');
            submit('/school/library/issues', {
              bookId: f.get('bookId'),
              borrowerType,
              studentId: borrowerType === 'student' ? f.get('studentId') : null,
              staffId: borrowerType === 'staff' ? f.get('staffId') : null,
              dueDate: f.get('dueDate'),
            }, () => { issuesRes.reload(); booksRes.reload(); }, 'Book issued');
          }} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Book *</span>
              <select className="input" name="bookId" required>{books.filter((b) => b.availableCopies > 0).map((b) => <option key={b._id} value={b._id}>{b.title} ({b.availableCopies} avail)</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Borrower type</span>
              <select className="input" name="borrowerType"><option value="student">Student</option><option value="staff">Staff</option></select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Student (if student)</span>
              <select className="input" name="studentId"><option value="">Select…</option>{students.map((s) => <option key={s._id} value={s._id}>{s.fullName}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Staff (if staff)</span>
              <select className="input" name="staffId"><option value="">Select…</option>{staffList.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
            </label>
            <Field label="Due date *" name="dueDate" type="date" required />
            <button className="btn btn-primary w-full" disabled={busy}>Issue book</button>
          </form>
        </Modal>
      )}
    </>
  );
}

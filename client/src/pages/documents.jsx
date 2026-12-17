import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, Field, Modal, PageHeader, Skeleton, useFetch, useToast } from '../ui.jsx';

const CATEGORIES = [
  'school_certificate', 'staff_document', 'student_document', 'purchase_invoice',
  'equipment_warranty', 'building_document', 'inspection_report', 'maintenance_document', 'financial_document',
];

export function DocumentsPage() {
  const toast = useToast();
  const canWrite = useSelector((s) => s.auth.user.permissions.includes('school:documents:write'));
  const [category, setCategory] = useState('');
  const [modal, setModal] = useState(false);
  const [busy, setBusy] = useState(false);

  const res = useFetch('/school/documents', category ? { category } : {});

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      await api.post('/school/documents', {
        title: f.get('title'),
        category: f.get('category'),
        fileName: f.get('fileName'),
        storageUrl: f.get('storageUrl'),
        visibility: f.get('visibility'),
      });
      toast('Document saved');
      setModal(false);
      res.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    try {
      await api.delete(`/school/documents/${id}`);
      toast('Document deleted');
      res.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  return (
    <>
      <PageHeader title="Documents" subtitle="Centralized certificates, invoices, warranties & inspection records">
        {canWrite && <button className="btn btn-primary" onClick={() => setModal(true)}>+ Register document</button>}
      </PageHeader>

      <div className="card mb-4 flex gap-3">
        <select className="input w-56" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}
        </select>
      </div>

      <div className="card">
        {res.loading ? <Skeleton /> : (
          <DataTable rows={res.data?.items ?? []} empty={{ title: 'No documents registered yet' }} columns={[
            { label: 'Code', render: (r) => <span className="font-mono text-xs">{r.docCode}</span> },
            { label: 'Title', render: (r) => <><p className="font-medium">{r.title}</p><p className="muted">{r.fileName}</p></> },
            { label: 'Category', render: (r) => <span className="capitalize">{r.category.replace('_', ' ')}</span> },
            { label: 'Visibility', render: (r) => <Badge value={r.visibility === 'admin_only' ? 'suspended' : 'active'} /> },
            {
              label: 'Actions',
              render: (r) => (
                <div className="flex gap-2">
                  <a className="btn btn-ghost text-xs text-indigo-600" href={r.storageUrl} target="_blank" rel="noreferrer">Open</a>
                  {canWrite && <button className="btn btn-ghost text-xs text-rose-600" onClick={() => remove(r._id)}>Delete</button>}
                </div>
              ),
            },
          ]} />
        )}
      </div>

      {modal && (
        <Modal title="Register document" onClose={() => setModal(false)}>
          <form onSubmit={submit} className="space-y-3">
            <Field label="Title *" name="title" required />
            <label className="block"><span className="mb-1 block text-sm font-medium">Category</span>
              <select className="input" name="category">{CATEGORIES.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}</select>
            </label>
            <Field label="File name *" name="fileName" required placeholder="affiliation-cert.pdf" />
            <Field label="Storage URL *" name="storageUrl" required placeholder="https://..." />
            <label className="block"><span className="mb-1 block text-sm font-medium">Visibility</span>
              <select className="input" name="visibility"><option value="staff">Staff</option><option value="admin_only">Admin only</option><option value="parents_students">Parents & Students</option></select>
            </label>
            <button className="btn btn-primary w-full" disabled={busy}>Save document</button>
          </form>
        </Modal>
      )}
    </>
  );
}

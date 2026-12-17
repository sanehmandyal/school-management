import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, ErrorBox, Field, Modal, PageHeader, Pagination, Skeleton, useFetch, useToast } from '../ui.jsx';

export function StudentsPage() {
  const toast = useToast();
  const canWrite = useSelector((s) => s.auth.user.permissions.includes('school:students:write'));
  const [query, setQuery] = useState({ page: 1, search: '', classId: '', status: '' });
  const [modal, setModal] = useState(null); // 'add' | { edit } | { card } | { transfer } | 'promote'
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);

  const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== ''));
  const { data, error, loading, reload } = useFetch('/school/students', params);
  const { data: classesData } = useFetch('/school/academics/classes');
  const { data: sectionsData } = useFetch('/school/academics/sections');
  const { data: sessionsData } = useFetch('/school/academics/sessions');

  const classes = classesData?.items ?? [];
  const sections = sectionsData?.items ?? [];
  const sessions = sessionsData?.items ?? [];

  const saveStudent = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = {
      admissionNumber: f.get('admissionNumber'),
      fullName: f.get('fullName'),
      gender: f.get('gender') || undefined,
      dateOfBirth: f.get('dateOfBirth') || undefined,
      bloodGroup: f.get('bloodGroup') || undefined,
      phone: f.get('phone') || undefined,
      email: f.get('email') || undefined,
      classId: f.get('classId') || null,
      sectionId: f.get('sectionId') || null,
      sessionId: f.get('sessionId') || null,
      rollNumber: f.get('rollNumber') || undefined,
      previousSchool: f.get('previousSchool') || undefined,
      house: f.get('house') || undefined,
      parent: {
        fatherName: f.get('fatherName') || undefined,
        motherName: f.get('motherName') || undefined,
        phone: f.get('parentPhone') || undefined,
        email: f.get('parentEmail') || undefined,
        emergencyContact: f.get('emergencyContact') || undefined,
      },
    };
    setBusy(true);
    try {
      if (modal?.edit) {
        await api.patch(`/school/students/${modal.edit._id}`, body);
        toast('Student updated');
      } else {
        await api.post('/school/students', body);
        toast('Student admitted');
      }
      setModal(null);
      reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const archiveStudent = async (s) => {
    try {
      await api.post(`/school/students/${s._id}/archive`);
      toast('Student archived');
      reload();
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  const transferStudent = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      await api.post(`/school/students/${modal.transfer._id}/transfer`, {
        destinationSchool: f.get('destinationSchool'),
        reason: f.get('reason'),
      });
      toast('Student transferred');
      setModal(null);
      reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const promoteSelected = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      const { data: res } = await api.post('/school/students/promote', {
        studentIds: selected,
        targetClassId: f.get('targetClassId'),
        targetSectionId: f.get('targetSectionId') || null,
        targetSessionId: f.get('targetSessionId') || null,
      });
      toast(`Promoted ${res.promotedCount} student(s)`);
      setSelected([]);
      setModal(null);
      reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    try {
      const res = await api.get('/school/students/export', { params, responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'students.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  const toggleSelect = (id) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const editing = modal?.edit;

  return (
    <>
      <PageHeader title="Students" subtitle="Admissions, profiles, ID cards, promotions & transfers">
        <button className="btn btn-ghost" onClick={exportCsv}>Export CSV</button>
        {canWrite && selected.length > 0 && (
          <button className="btn btn-ghost" onClick={() => setModal('promote')}>Promote ({selected.length})</button>
        )}
        {canWrite && <button className="btn btn-primary" onClick={() => setModal('add')}>+ Admit student</button>}
      </PageHeader>

      <div className="card mb-4 flex flex-wrap gap-3">
        <input className="input flex-1 min-w-48" placeholder="Search name, ID, admission no…" value={query.search}
          onChange={(e) => setQuery({ ...query, page: 1, search: e.target.value })} />
        <select className="input w-44" value={query.classId} onChange={(e) => setQuery({ ...query, page: 1, classId: e.target.value })}>
          <option value="">All classes</option>
          {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
        </select>
        <select className="input w-40" value={query.status} onChange={(e) => setQuery({ ...query, page: 1, status: e.target.value })}>
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="promoted">Promoted</option>
          <option value="transferred">Transferred</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {error ? <ErrorBox message={error} onRetry={reload} /> : loading ? <Skeleton /> : (
        <div className="card">
          <DataTable
            rows={data.items}
            empty={{ title: 'No students found', hint: canWrite ? 'Admit your first student to get started.' : undefined }}
            columns={[
              ...(canWrite ? [{
                label: '',
                render: (r) => <input type="checkbox" checked={selected.includes(r._id)} onChange={() => toggleSelect(r._id)} aria-label={`Select ${r.fullName}`} />,
              }] : []),
              { label: 'ID / Admission', render: (r) => <><p className="font-mono text-xs">{r.studentCode}</p><p className="muted">{r.admissionNumber}</p></> },
              { label: 'Name', render: (r) => <><p className="font-medium">{r.fullName}</p><p className="muted">{r.parent?.fatherName || r.phone || '—'}</p></> },
              { label: 'Class', render: (r) => `${r.classId?.name ?? '—'}${r.sectionId ? ` - ${r.sectionId.name}` : ''}` },
              { label: 'Roll No', render: (r) => r.rollNumber || '—' },
              { label: 'Status', render: (r) => <Badge value={r.status === 'promoted' ? 'active' : r.status} /> },
              {
                label: 'Actions',
                render: (r) => (
                  <div className="flex flex-wrap gap-1">
                    <button className="btn btn-ghost text-xs" onClick={() => setModal({ card: r })}>ID Card</button>
                    {canWrite && <button className="btn btn-ghost text-xs" onClick={() => setModal({ edit: r })}>Edit</button>}
                    {canWrite && r.status !== 'transferred' && (
                      <button className="btn btn-ghost text-xs" onClick={() => setModal({ transfer: r })}>Transfer</button>
                    )}
                    {canWrite && r.status !== 'archived' && (
                      <button className="btn btn-ghost text-xs text-rose-600" onClick={() => archiveStudent(r)}>Archive</button>
                    )}
                  </div>
                ),
              },
            ]}
          />
          <Pagination data={data} onPage={(page) => setQuery({ ...query, page })} />
        </div>
      )}

      {(modal === 'add' || editing) && (
        <Modal title={editing ? `Edit ${editing.fullName}` : 'Admit student'} onClose={() => setModal(null)}>
          <form onSubmit={saveStudent} className="grid gap-3 sm:grid-cols-2">
            <Field label="Admission number *" name="admissionNumber" required defaultValue={editing?.admissionNumber} />
            <Field label="Full name *" name="fullName" required defaultValue={editing?.fullName} />
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Gender</span>
              <select className="input" name="gender" defaultValue={editing?.gender ?? ''}>
                <option value="">Select…</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </label>
            <Field label="Date of birth" name="dateOfBirth" type="date" defaultValue={editing?.dateOfBirth?.slice(0, 10)} />
            <Field label="Blood group" name="bloodGroup" defaultValue={editing?.bloodGroup} />
            <Field label="Phone" name="phone" type="tel" defaultValue={editing?.phone} />
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Class</span>
              <select className="input" name="classId" defaultValue={editing?.classId?._id ?? ''}>
                <option value="">Unassigned</option>
                {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Section</span>
              <select className="input" name="sectionId" defaultValue={editing?.sectionId?._id ?? ''}>
                <option value="">Unassigned</option>
                {sections.map((s) => <option key={s._id} value={s._id}>{s.classId?.name} - {s.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Session</span>
              <select className="input" name="sessionId" defaultValue={editing?.sessionId?._id ?? ''}>
                <option value="">Select…</option>
                {sessions.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </label>
            <Field label="Roll number" name="rollNumber" defaultValue={editing?.rollNumber} />
            <Field label="Father's name" name="fatherName" defaultValue={editing?.parent?.fatherName} />
            <Field label="Mother's name" name="motherName" defaultValue={editing?.parent?.motherName} />
            <Field label="Parent phone" name="parentPhone" type="tel" defaultValue={editing?.parent?.phone} />
            <Field label="Emergency contact" name="emergencyContact" type="tel" defaultValue={editing?.parent?.emergencyContact} />
            <Field label="House" name="house" defaultValue={editing?.house} />
            <Field label="Previous school" name="previousSchool" defaultValue={editing?.previousSchool} />
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy}>{editing ? 'Save changes' : 'Admit student'}</button>
            </div>
          </form>
        </Modal>
      )}

      {modal?.card && (
        <Modal title="Student ID Card" onClose={() => setModal(null)}>
          <div className="rounded-xl border-2 border-indigo-600 p-5 text-sm">
            <div className="mb-3 flex items-center justify-between border-b pb-2 dark:border-slate-700">
              <span className="font-bold text-indigo-600">STUDENT IDENTITY CARD</span>
              <span className="font-mono text-xs">{modal.card.studentCode}</span>
            </div>
            <p className="text-lg font-bold">{modal.card.fullName}</p>
            <p className="muted mb-3">Admission No: {modal.card.admissionNumber}</p>
            <dl className="grid grid-cols-2 gap-2">
              <div><dt className="muted">Class</dt><dd>{modal.card.classId?.name ?? '—'} {modal.card.sectionId?.name ?? ''}</dd></div>
              <div><dt className="muted">Roll No</dt><dd>{modal.card.rollNumber || '—'}</dd></div>
              <div><dt className="muted">Blood Group</dt><dd>{modal.card.bloodGroup || '—'}</dd></div>
              <div><dt className="muted">Emergency</dt><dd>{modal.card.parent?.emergencyContact || modal.card.parent?.phone || '—'}</dd></div>
            </dl>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button className="btn btn-primary" onClick={() => window.print()}>Print ID Card</button>
          </div>
        </Modal>
      )}

      {modal?.transfer && (
        <Modal title={`Transfer ${modal.transfer.fullName}`} onClose={() => setModal(null)}>
          <form onSubmit={transferStudent} className="space-y-3">
            <Field label="Destination school *" name="destinationSchool" required />
            <Field label="Reason" name="reason" />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy}>Confirm transfer</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === 'promote' && (
        <Modal title={`Promote ${selected.length} student(s)`} onClose={() => setModal(null)}>
          <form onSubmit={promoteSelected} className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Target class *</span>
              <select className="input" name="targetClassId" required>
                <option value="">Select class…</option>
                {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Target section</span>
              <select className="input" name="targetSectionId">
                <option value="">Keep / Unassigned</option>
                {sections.map((s) => <option key={s._id} value={s._id}>{s.classId?.name} - {s.name}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Target session</span>
              <select className="input" name="targetSessionId">
                <option value="">Keep current</option>
                {sessions.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy}>Promote</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

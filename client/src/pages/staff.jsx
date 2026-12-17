import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, ErrorBox, Field, Modal, PageHeader, Pagination, Skeleton, useFetch, useToast } from '../ui.jsx';

const CATEGORIES = [
  ['teaching', 'Teaching'], ['non_teaching', 'Non-teaching'], ['administrative', 'Administrative'],
  ['security', 'Security'], ['cleaning', 'Cleaning'], ['maintenance', 'Maintenance'],
  ['driver', 'Driver'], ['support', 'Support'],
];

export function StaffPage() {
  const toast = useToast();
  const canWrite = useSelector((s) => s.auth.user.permissions.includes('school:staff:write'));
  const [tab, setTab] = useState('directory');
  const [query, setQuery] = useState({ page: 1, search: '', category: '' });
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== ''));
  const staffRes = useFetch('/school/staff', params);
  const leavesRes = useFetch('/school/staff/leaves');
  const payrollRes = useFetch('/school/staff/payroll');
  const deptRes = useFetch('/school/academics/departments');

  const departments = deptRes.data?.items ?? [];
  const allStaff = staffRes.data?.items ?? [];

  const saveStaff = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = {
      name: f.get('name'),
      category: f.get('category'),
      designation: f.get('designation') || undefined,
      departmentId: f.get('departmentId') || null,
      email: f.get('email') || undefined,
      phone: f.get('phone') || undefined,
      qualification: f.get('qualification') || undefined,
      experienceYears: Number(f.get('experienceYears') || 0),
      employmentStatus: f.get('employmentStatus') || 'active',
      salary: {
        basic: Number(f.get('basic') || 0),
        allowances: Number(f.get('allowances') || 0),
        deductions: Number(f.get('deductions') || 0),
      },
    };
    setBusy(true);
    try {
      if (modal?.edit) {
        await api.patch(`/school/staff/${modal.edit._id}`, body);
        toast('Staff updated');
      } else {
        await api.post('/school/staff', body);
        toast('Staff added');
      }
      setModal(null);
      staffRes.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const requestLeave = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      await api.post('/school/staff/leaves', {
        staffId: f.get('staffId'),
        leaveType: f.get('leaveType'),
        startDate: f.get('startDate'),
        endDate: f.get('endDate'),
        reason: f.get('reason'),
      });
      toast('Leave request submitted');
      setModal(null);
      leavesRes.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const reviewLeave = async (id, status) => {
    try {
      await api.patch(`/school/staff/leaves/${id}`, { status });
      toast(`Leave ${status}`);
      leavesRes.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  const recordSalary = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      await api.post('/school/staff/payroll', {
        staffId: f.get('staffId'),
        month: f.get('month'),
        basic: Number(f.get('basic') || 0),
        allowances: Number(f.get('allowances') || 0),
        deductions: Number(f.get('deductions') || 0),
        status: 'paid',
        reference: f.get('reference') || undefined,
      });
      toast('Salary recorded');
      setModal(null);
      payrollRes.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const editing = modal?.edit;

  return (
    <>
      <PageHeader title="Staff & HR" subtitle="Teachers, non-teaching employees, leaves & payroll">
        {canWrite && tab === 'directory' && <button className="btn btn-primary" onClick={() => setModal('add')}>+ Add staff</button>}
        {canWrite && tab === 'leaves' && <button className="btn btn-primary" onClick={() => setModal('leave')}>+ Request leave</button>}
        {canWrite && tab === 'payroll' && <button className="btn btn-primary" onClick={() => setModal('salary')}>+ Record salary</button>}
      </PageHeader>

      <div className="mb-4 flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {[['directory', 'Directory'], ['leaves', 'Leave Management'], ['payroll', 'Payroll']].map(([k, label]) => (
          <button key={k} className={`btn ${tab === k ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      {tab === 'directory' && (
        <>
          <div className="card mb-4 flex flex-wrap gap-3">
            <input className="input flex-1 min-w-48" placeholder="Search name, employee ID, designation…" value={query.search}
              onChange={(e) => setQuery({ ...query, page: 1, search: e.target.value })} />
            <select className="input w-44" value={query.category} onChange={(e) => setQuery({ ...query, page: 1, category: e.target.value })}>
              <option value="">All categories</option>
              {CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          {staffRes.error ? <ErrorBox message={staffRes.error} onRetry={staffRes.reload} /> : staffRes.loading ? <Skeleton /> : (
            <div className="card">
              <DataTable
                rows={staffRes.data.items}
                empty={{ title: 'No staff records yet' }}
                columns={[
                  { label: 'ID', render: (r) => <span className="font-mono text-xs">{r.employeeCode}</span> },
                  { label: 'Name', render: (r) => <><p className="font-medium">{r.name}</p><p className="muted">{r.designation || r.category}</p></> },
                  { label: 'Category', render: (r) => <span className="capitalize">{r.category.replace('_', ' ')}</span> },
                  { label: 'Department', render: (r) => r.departmentId?.name ?? '—' },
                  { label: 'Net Salary', render: (r) => ((r.salary?.basic ?? 0) + (r.salary?.allowances ?? 0) - (r.salary?.deductions ?? 0)).toLocaleString() },
                  { label: 'Status', render: (r) => <Badge value={r.employmentStatus === 'active' ? 'active' : 'suspended'} /> },
                  ...(canWrite ? [{ label: 'Actions', render: (r) => <button className="btn btn-ghost text-xs" onClick={() => setModal({ edit: r })}>Edit</button> }] : []),
                ]}
              />
              <Pagination data={staffRes.data} onPage={(page) => setQuery({ ...query, page })} />
            </div>
          )}
        </>
      )}

      {tab === 'leaves' && (
        <div className="card">
          {leavesRes.loading ? <Skeleton /> : (
            <DataTable
              rows={leavesRes.data?.items ?? []}
              empty={{ title: 'No leave requests' }}
              columns={[
                { label: 'Staff', render: (r) => `${r.staffId?.name ?? '—'} (${r.staffId?.employeeCode ?? ''})` },
                { label: 'Type', render: (r) => <span className="capitalize">{r.leaveType}</span> },
                { label: 'Dates', render: (r) => `${r.startDate?.slice(0, 10)} → ${r.endDate?.slice(0, 10)}` },
                { label: 'Reason', render: (r) => r.reason || '—' },
                { label: 'Status', render: (r) => <Badge value={r.status === 'approved' ? 'active' : r.status} /> },
                ...(canWrite ? [{
                  label: 'Actions',
                  render: (r) => r.status === 'pending' ? (
                    <div className="flex gap-1">
                      <button className="btn btn-ghost text-xs text-emerald-600" onClick={() => reviewLeave(r._id, 'approved')}>Approve</button>
                      <button className="btn btn-ghost text-xs text-rose-600" onClick={() => reviewLeave(r._id, 'rejected')}>Reject</button>
                    </div>
                  ) : '—',
                }] : []),
              ]}
            />
          )}
        </div>
      )}

      {tab === 'payroll' && (
        <div className="card">
          {payrollRes.loading ? <Skeleton /> : (
            <DataTable
              rows={payrollRes.data?.items ?? []}
              empty={{ title: 'No salary records yet' }}
              columns={[
                { label: 'Month', render: (r) => <span className="font-mono">{r.month}</span> },
                { label: 'Staff', render: (r) => `${r.staffId?.name ?? '—'} (${r.staffId?.employeeCode ?? ''})` },
                { label: 'Basic', render: (r) => r.basic.toLocaleString() },
                { label: 'Allowances', render: (r) => r.allowances.toLocaleString() },
                { label: 'Deductions', render: (r) => r.deductions.toLocaleString() },
                { label: 'Net Paid', render: (r) => <span className="font-semibold">{r.netPaid.toLocaleString()}</span> },
                { label: 'Status', render: (r) => <Badge value={r.status === 'paid' ? 'active' : 'pending'} /> },
              ]}
            />
          )}
        </div>
      )}

      {(modal === 'add' || editing) && (
        <Modal title={editing ? `Edit ${editing.name}` : 'Add staff member'} onClose={() => setModal(null)}>
          <form onSubmit={saveStaff} className="grid gap-3 sm:grid-cols-2">
            <Field label="Full name *" name="name" required defaultValue={editing?.name} />
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Category</span>
              <select className="input" name="category" defaultValue={editing?.category ?? 'teaching'}>
                {CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <Field label="Designation" name="designation" defaultValue={editing?.designation} />
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Department</span>
              <select className="input" name="departmentId" defaultValue={editing?.departmentId?._id ?? ''}>
                <option value="">None</option>
                {departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
              </select>
            </label>
            <Field label="Email" name="email" type="email" defaultValue={editing?.email} />
            <Field label="Phone" name="phone" type="tel" defaultValue={editing?.phone} />
            <Field label="Qualification" name="qualification" defaultValue={editing?.qualification} />
            <Field label="Experience (years)" name="experienceYears" type="number" defaultValue={editing?.experienceYears ?? 0} />
            <Field label="Basic salary" name="basic" type="number" defaultValue={editing?.salary?.basic ?? 0} />
            <Field label="Allowances" name="allowances" type="number" defaultValue={editing?.salary?.allowances ?? 0} />
            <Field label="Deductions" name="deductions" type="number" defaultValue={editing?.salary?.deductions ?? 0} />
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Status</span>
              <select className="input" name="employmentStatus" defaultValue={editing?.employmentStatus ?? 'active'}>
                <option value="active">Active</option>
                <option value="on_leave">On leave</option>
                <option value="resigned">Resigned</option>
                <option value="terminated">Terminated</option>
              </select>
            </label>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy}>Save</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === 'leave' && (
        <Modal title="Request leave" onClose={() => setModal(null)}>
          <form onSubmit={requestLeave} className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Staff member *</span>
              <select className="input" name="staffId" required>
                <option value="">Select…</option>
                {allStaff.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.employeeCode})</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Leave type</span>
              <select className="input" name="leaveType">
                <option value="casual">Casual</option>
                <option value="sick">Sick</option>
                <option value="earned">Earned</option>
                <option value="unpaid">Unpaid</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start date *" name="startDate" type="date" required />
              <Field label="End date *" name="endDate" type="date" required />
            </div>
            <Field label="Reason" name="reason" />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy}>Submit</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === 'salary' && (
        <Modal title="Record salary payment" onClose={() => setModal(null)}>
          <form onSubmit={recordSalary} className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Staff member *</span>
              <select className="input" name="staffId" required>
                <option value="">Select…</option>
                {allStaff.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.employeeCode})</option>)}
              </select>
            </label>
            <Field label="Month (YYYY-MM) *" name="month" required defaultValue={new Date().toISOString().slice(0, 7)} />
            <div className="grid grid-cols-3 gap-2">
              <Field label="Basic *" name="basic" type="number" required defaultValue={0} />
              <Field label="Allowances" name="allowances" type="number" defaultValue={0} />
              <Field label="Deductions" name="deductions" type="number" defaultValue={0} />
            </div>
            <Field label="Payment reference" name="reference" />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy}>Record payment</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

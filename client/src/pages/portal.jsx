import { useEffect, useState } from 'react';
import { api, errorText } from '../api.js';
import { Badge, DataTable, Empty, Field, Modal, PageHeader, Skeleton, Stat, useFetch, useToast } from '../ui.jsx';

function PortalOverview({ data, isParent, onRequestLeave }) {
  const { student, attendance, homework, results, fees, timetable, announcements } = data;
  const presentCount = attendance.filter((a) => a.status === 'present' || a.status === 'late').length;
  const attPct = attendance.length ? Math.round((presentCount / attendance.length) * 100) : 0;
  const pendingFee = fees.filter((f) => f.status !== 'paid' && f.status !== 'refunded')
    .reduce((s, f) => s + Math.max(0, f.amount - (f.concession || 0) + (f.lateFee || 0) - f.paidAmount), 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Class / Section" value={`${student.classId?.name ?? '—'} ${student.sectionId?.name ?? ''}`} note={`Roll: ${student.rollNumber || '—'}`} />
        <Stat label="Attendance (last 30)" value={`${attPct}%`} note={`${presentCount} / ${attendance.length} present`} />
        <Stat label="Homework Items" value={homework.length} />
        {isParent ? <Stat label="Pending Fees" value={pendingFee.toLocaleString()} /> : <Stat label="Exam Results" value={results.length} />}
      </div>

      {isParent && (
        <div className="flex justify-end">
          <button className="btn btn-primary" onClick={onRequestLeave}>+ Submit Leave Application</button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold">Homework & Assignments</h2>
          <DataTable rows={homework} empty={{ title: 'No homework assigned' }} columns={[
            { label: 'Subject', render: (r) => r.subjectId?.name ?? '—' },
            { label: 'Title', render: (r) => r.title },
            { label: 'Due', render: (r) => r.dueDate?.slice(0, 10) },
          ]} />
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold">Examination Results</h2>
          <DataTable rows={results} empty={{ title: 'No results published yet' }} columns={[
            { label: 'Exam', render: (r) => r.examinationId?.name ?? '—' },
            { label: 'Subject', render: (r) => r.subjectId?.name ?? '—' },
            { label: 'Marks', render: (r) => `${r.marksObtained} / ${r.maxMarks}` },
            { label: 'Grade', render: (r) => <span className="font-semibold">{r.grade}</span> },
          ]} />
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold">Timetable</h2>
          <DataTable rows={timetable} empty={{ title: 'No timetable configured' }} columns={[
            { label: 'Day', render: (r) => r.dayOfWeek },
            { label: 'Periods', render: (r) => r.periods?.map((p) => `P${p.periodNumber}: ${p.subjectId?.name ?? ''}`).join(', ') },
          ]} />
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold">Announcements</h2>
          {announcements.length ? (
            <ul className="space-y-2 text-sm">
              {announcements.map((a) => (
                <li key={a._id} className="border-b border-slate-100 pb-2 dark:border-slate-800">
                  <p className="font-medium">{a.title}</p>
                  <p className="muted">{a.message}</p>
                </li>
              ))}
            </ul>
          ) : <Empty title="No announcements" />}
        </section>
      </div>

      {isParent && (
        <section className="card">
          <h2 className="mb-3 font-semibold">Fee Status & Receipts</h2>
          <DataTable rows={fees} empty={{ title: 'No fee records' }} columns={[
            { label: 'Code', render: (r) => <span className="font-mono text-xs">{r.feeCode}</span> },
            { label: 'Title', render: (r) => r.title },
            { label: 'Amount', render: (r) => r.amount.toLocaleString() },
            { label: 'Paid', render: (r) => r.paidAmount.toLocaleString() },
            { label: 'Status', render: (r) => <Badge value={r.status === 'paid' ? 'active' : 'pending'} /> },
          ]} />
        </section>
      )}
    </div>
  );
}

export function ParentPortal() {
  const toast = useToast();
  const childrenRes = useFetch('/school/portal/children');
  const children = childrenRes.data?.children ?? [];
  const [selectedId, setSelectedId] = useState('');
  const [overview, setOverview] = useState(null);
  const [leaveModal, setLeaveModal] = useState(false);

  const activeId = selectedId || children[0]?._id || '';

  useEffect(() => {
    if (!activeId) return;
    api.get(`/school/portal/children/${activeId}/overview`).then(({ data }) => setOverview(data)).catch(() => {});
  }, [activeId]);

  const submitLeave = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      await api.post(`/school/portal/children/${activeId}/leave`, {
        startDate: f.get('startDate'), endDate: f.get('endDate'), reason: f.get('reason'),
      });
      toast('Leave application submitted');
      setLeaveModal(false);
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  if (childrenRes.loading) return <Skeleton />;
  if (!children.length) return <Empty title="No linked children" hint="Ask your school administrator to link your student(s) to your parent account." />;

  return (
    <>
      <PageHeader title="Parent Portal" subtitle="Track attendance, homework, exam results, fees & submit leave requests">
        <select className="input w-56" value={activeId} onChange={(e) => setSelectedId(e.target.value)}>
          {children.map((c) => <option key={c._id} value={c._id}>{c.fullName} ({c.studentCode})</option>)}
        </select>
      </PageHeader>
      {overview ? <PortalOverview data={overview} isParent onRequestLeave={() => setLeaveModal(true)} /> : <Skeleton />}

      {leaveModal && (
        <Modal title="Submit Leave Application" onClose={() => setLeaveModal(false)}>
          <form onSubmit={submitLeave} className="space-y-3">
            <Field label="Start date *" name="startDate" type="date" required />
            <Field label="End date *" name="endDate" type="date" required />
            <Field label="Reason *" name="reason" required />
            <button className="btn btn-primary w-full">Submit</button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function StudentPortal() {
  const { data, loading } = useFetch('/school/portal/me');
  if (loading) return <Skeleton />;
  if (!data) return <Empty title="Student profile not linked" hint="Contact your school administrator." />;
  return (
    <>
      <PageHeader title={`Welcome, ${data.student.fullName}`} subtitle={`${data.student.studentCode} · Student Portal`} />
      <PortalOverview data={data} isParent={false} />
    </>
  );
}

import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, PageHeader, Skeleton, Stat, useFetch, useToast } from '../ui.jsx';

export function AttendancePage() {
  const toast = useToast();
  const canWrite = useSelector((s) => s.auth.user.permissions.includes('school:attendance:write'));
  const [tab, setTab] = useState('students');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [classId, setClassId] = useState('');
  const [marks, setMarks] = useState({});
  const [busy, setBusy] = useState(false);

  const classesRes = useFetch('/school/academics/classes');
  const studentsRes = useFetch('/school/students', classId ? { classId, limit: 100 } : { limit: 100 });
  const staffRes = useFetch('/school/staff', { limit: 100 });
  const reportRes = useFetch('/school/attendance', {
    subjectType: tab === 'staff' ? 'staff' : 'student',
    ...(tab === 'reports' ? { month } : { date }),
    ...(classId ? { classId } : {}),
  });

  const classes = classesRes.data?.items ?? [];
  const students = studentsRes.data?.items ?? [];
  const staffList = staffRes.data?.items ?? [];

  const setStatus = (id, status) => setMarks((prev) => ({ ...prev, [id]: status }));

  const saveStudentAttendance = async () => {
    if (!classId) return toast('Select a class first', 'error');
    const records = students.map((s) => ({ studentId: s._id, status: marks[s._id] ?? 'present' }));
    if (!records.length) return toast('No students in this class', 'error');
    setBusy(true);
    try {
      await api.post('/school/attendance/students', { date, classId, records });
      toast(`Saved attendance for ${records.length} student(s)`);
      reportRes.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveStaffAttendance = async () => {
    const records = staffList.map((s) => ({ staffId: s._id, status: marks[s._id] ?? 'present' }));
    if (!records.length) return toast('No staff records', 'error');
    setBusy(true);
    try {
      await api.post('/school/attendance/staff', { date, records });
      toast(`Saved attendance for ${records.length} staff member(s)`);
      reportRes.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const summary = reportRes.data?.summary ?? { present: 0, absent: 0, late: 0, leave: 0, total: 0, percentage: 0 };

  return (
    <>
      <PageHeader title="Attendance" subtitle="Daily student & staff attendance and monthly reports" />

      <div className="mb-4 flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {[['students', 'Mark Student Attendance'], ['staff', 'Mark Staff Attendance'], ['reports', 'Monthly Reports']].map(([k, label]) => (
          <button key={k} className={`btn ${tab === k ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Total Marked" value={summary.total} />
        <Stat label="Present" value={summary.present} />
        <Stat label="Absent" value={summary.absent} />
        <Stat label="Late / Leave" value={`${summary.late} / ${summary.leave}`} />
        <Stat label="Attendance %" value={`${summary.percentage}%`} />
      </div>

      {tab === 'students' && (
        <div className="card">
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Date</span>
              <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Class *</span>
              <select className="input w-48" value={classId} onChange={(e) => setClassId(e.target.value)}>
                <option value="">Select class…</option>
                {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </label>
            {canWrite && <button className="btn btn-primary" disabled={busy} onClick={saveStudentAttendance}>Save attendance</button>}
          </div>
          {studentsRes.loading ? <Skeleton /> : (
            <DataTable rows={students} empty={{ title: 'Select a class with students to mark attendance' }} columns={[
              { label: 'ID', render: (r) => <span className="font-mono text-xs">{r.studentCode}</span> },
              { label: 'Student', render: (r) => r.fullName },
              { label: 'Roll No', render: (r) => r.rollNumber || '—' },
              {
                label: 'Status',
                render: (r) => (
                  <div className="flex flex-wrap gap-1">
                    {['present', 'absent', 'late', 'leave'].map((st) => (
                      <button key={st} type="button" onClick={() => setStatus(r._id, st)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${(marks[r._id] ?? 'present') === st ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                        {st}
                      </button>
                    ))}
                  </div>
                ),
              },
            ]} />
          )}
        </div>
      )}

      {tab === 'staff' && (
        <div className="card">
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Date</span>
              <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            {canWrite && <button className="btn btn-primary" disabled={busy} onClick={saveStaffAttendance}>Save staff attendance</button>}
          </div>
          {staffRes.loading ? <Skeleton /> : (
            <DataTable rows={staffList} empty={{ title: 'No staff records yet' }} columns={[
              { label: 'ID', render: (r) => <span className="font-mono text-xs">{r.employeeCode}</span> },
              { label: 'Staff', render: (r) => r.name },
              { label: 'Category', render: (r) => <span className="capitalize">{r.category.replace('_', ' ')}</span> },
              {
                label: 'Status',
                render: (r) => (
                  <div className="flex flex-wrap gap-1">
                    {['present', 'absent', 'late', 'leave'].map((st) => (
                      <button key={st} type="button" onClick={() => setStatus(r._id, st)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${(marks[r._id] ?? 'present') === st ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                        {st}
                      </button>
                    ))}
                  </div>
                ),
              },
            ]} />
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="card">
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Month</span>
              <input className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
            </label>
          </div>
          {reportRes.loading ? <Skeleton /> : (
            <DataTable rows={reportRes.data?.items ?? []} empty={{ title: 'No attendance records for this month' }} columns={[
              { label: 'Date', render: (r) => r.date },
              { label: 'Name', render: (r) => r.studentId?.fullName ?? r.staffId?.name ?? '—' },
              { label: 'Class', render: (r) => r.classId?.name ?? '—' },
              { label: 'Status', render: (r) => <Badge value={r.status === 'present' ? 'active' : r.status === 'absent' ? 'suspended' : 'pending'} /> },
            ]} />
          )}
        </div>
      )}
    </>
  );
}

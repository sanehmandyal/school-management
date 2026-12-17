import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, Field, Modal, PageHeader, Skeleton, useFetch, useToast } from '../ui.jsx';

export function AcademicsPage() {
  const toast = useToast();
  const canWrite = useSelector((s) => s.auth.user.permissions.includes('school:academics:write'));
  const [tab, setTab] = useState('classes');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const classesRes = useFetch('/school/academics/classes');
  const sectionsRes = useFetch('/school/academics/sections');
  const deptsRes = useFetch('/school/academics/departments');
  const subjectsRes = useFetch('/school/academics/subjects');
  const sessionsRes = useFetch('/school/academics/sessions');
  const examsRes = useFetch('/school/academics/examinations');
  const resultsRes = useFetch('/school/academics/results');
  const homeworkRes = useFetch('/school/academics/homework');
  const eventsRes = useFetch('/school/academics/events');
  const timetablesRes = useFetch('/school/academics/timetables');
  const staffRes = useFetch('/school/staff', { limit: 100 });
  const studentsRes = useFetch('/school/students', { limit: 100 });

  const classes = classesRes.data?.items ?? [];
  const sections = sectionsRes.data?.items ?? [];
  const depts = deptsRes.data?.items ?? [];
  const subjects = subjectsRes.data?.items ?? [];
  const sessions = sessionsRes.data?.items ?? [];
  const exams = examsRes.data?.items ?? [];
  const staffList = staffRes.data?.items ?? [];
  const students = studentsRes.data?.items ?? [];

  const submitForm = async (url, body, reloadFn, msg) => {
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

  const removeItem = async (url, reloadFn) => {
    try {
      await api.delete(url);
      toast('Deleted');
      reloadFn();
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  return (
    <>
      <PageHeader title="Academics" subtitle="Classes, sections, subjects, timetables, exams, homework & calendar" />

      <div className="mb-4 flex flex-wrap gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {[
          ['classes', 'Classes & Sections'],
          ['subjects', 'Departments & Subjects'],
          ['sessions', 'Sessions'],
          ['timetables', 'Timetables'],
          ['exams', 'Exams & Results'],
          ['homework', 'Homework'],
          ['calendar', 'Calendar & Holidays'],
        ].map(([k, label]) => (
          <button key={k} className={`btn ${tab === k ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      {tab === 'classes' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Classes</h2>
              {canWrite && <button className="btn btn-primary text-xs" onClick={() => setModal('class')}>+ Add class</button>}
            </div>
            {classesRes.loading ? <Skeleton rows={3} /> : (
              <DataTable rows={classes} empty={{ title: 'No classes yet' }} columns={[
                { label: 'Name', render: (r) => r.name },
                { label: 'Level', render: (r) => r.numericLevel },
                ...(canWrite ? [{ label: '', render: (r) => <button className="btn btn-ghost text-xs text-rose-600" onClick={() => removeItem(`/school/academics/classes/${r._id}`, classesRes.reload)}>Delete</button> }] : []),
              ]} />
            )}
          </section>
          <section className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Sections</h2>
              {canWrite && <button className="btn btn-primary text-xs" onClick={() => setModal('section')}>+ Add section</button>}
            </div>
            {sectionsRes.loading ? <Skeleton rows={3} /> : (
              <DataTable rows={sections} empty={{ title: 'No sections yet' }} columns={[
                { label: 'Class', render: (r) => r.classId?.name ?? '—' },
                { label: 'Section', render: (r) => r.name },
                { label: 'Class Teacher', render: (r) => r.classTeacherId?.name ?? '—' },
                { label: 'Cap', render: (r) => r.capacity },
              ]} />
            )}
          </section>
        </div>
      )}

      {tab === 'subjects' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Departments</h2>
              {canWrite && <button className="btn btn-primary text-xs" onClick={() => setModal('dept')}>+ Add department</button>}
            </div>
            <DataTable rows={depts} empty={{ title: 'No departments yet' }} columns={[
              { label: 'Name', render: (r) => r.name },
              { label: 'Code', render: (r) => r.code || '—' },
              { label: 'Head', render: (r) => r.headStaffId?.name ?? '—' },
            ]} />
          </section>
          <section className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Subjects</h2>
              {canWrite && <button className="btn btn-primary text-xs" onClick={() => setModal('subject')}>+ Add subject</button>}
            </div>
            <DataTable rows={subjects} empty={{ title: 'No subjects yet' }} columns={[
              { label: 'Name', render: (r) => r.name },
              { label: 'Code', render: (r) => r.code || '—' },
              { label: 'Type', render: (r) => <span className="capitalize">{r.type}</span> },
              { label: 'Department', render: (r) => r.departmentId?.name ?? '—' },
            ]} />
          </section>
        </div>
      )}

      {tab === 'sessions' && (
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Academic Sessions</h2>
            {canWrite && <button className="btn btn-primary text-xs" onClick={() => setModal('session')}>+ Add session</button>}
          </div>
          <DataTable rows={sessions} empty={{ title: 'No academic sessions yet' }} columns={[
            { label: 'Session', render: (r) => r.name },
            { label: 'Start', render: (r) => r.startDate?.slice(0, 10) },
            { label: 'End', render: (r) => r.endDate?.slice(0, 10) },
            { label: 'Current', render: (r) => r.isCurrent ? <Badge value="active" /> : '—' },
          ]} />
        </section>
      )}

      {tab === 'timetables' && (
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Class Timetables</h2>
            {canWrite && <button className="btn btn-primary text-xs" onClick={() => setModal('timetable')}>+ Set day timetable</button>}
          </div>
          <DataTable rows={timetablesRes.data?.items ?? []} empty={{ title: 'No timetables configured yet' }} columns={[
            { label: 'Class / Section', render: (r) => `${r.classId?.name ?? '—'} - ${r.sectionId?.name ?? '—'}` },
            { label: 'Day', render: (r) => r.dayOfWeek },
            { label: 'Periods', render: (r) => r.periods?.map((p) => `P${p.periodNumber}: ${p.subjectId?.name ?? ''}`).join(', ') },
          ]} />
        </section>
      )}

      {tab === 'exams' && (
        <div className="space-y-4">
          <section className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Examinations</h2>
              {canWrite && <button className="btn btn-primary text-xs" onClick={() => setModal('exam')}>+ Create exam</button>}
            </div>
            <DataTable rows={exams} empty={{ title: 'No examinations yet' }} columns={[
              { label: 'Name', render: (r) => r.name },
              { label: 'Type', render: (r) => <span className="capitalize">{r.type}</span> },
              { label: 'Dates', render: (r) => `${r.startDate?.slice(0, 10)} → ${r.endDate?.slice(0, 10)}` },
              { label: 'Status', render: (r) => <Badge value={r.status === 'completed' ? 'active' : 'pending'} /> },
            ]} />
          </section>
          <section className="card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Results & Marksheet</h2>
              {canWrite && <button className="btn btn-primary text-xs" onClick={() => setModal('result')}>+ Enter marks</button>}
            </div>
            <DataTable rows={resultsRes.data?.items ?? []} empty={{ title: 'No marks entered yet' }} columns={[
              { label: 'Exam', render: (r) => r.examinationId?.name ?? '—' },
              { label: 'Student', render: (r) => `${r.studentId?.fullName ?? '—'} (${r.studentId?.studentCode ?? ''})` },
              { label: 'Subject', render: (r) => r.subjectId?.name ?? '—' },
              { label: 'Marks', render: (r) => `${r.marksObtained} / ${r.maxMarks}` },
              { label: 'Grade', render: (r) => <span className="font-semibold">{r.grade}</span> },
            ]} />
          </section>
        </div>
      )}

      {tab === 'homework' && (
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Homework & Assignments</h2>
            {canWrite && <button className="btn btn-primary text-xs" onClick={() => setModal('homework')}>+ Assign homework</button>}
          </div>
          <DataTable rows={homeworkRes.data?.items ?? []} empty={{ title: 'No homework assigned yet' }} columns={[
            { label: 'Title', render: (r) => <><p className="font-medium">{r.title}</p><p className="muted">{r.description}</p></> },
            { label: 'Class', render: (r) => `${r.classId?.name ?? '—'}${r.sectionId ? ` - ${r.sectionId.name}` : ''}` },
            { label: 'Subject', render: (r) => r.subjectId?.name ?? '—' },
            { label: 'Due Date', render: (r) => r.dueDate?.slice(0, 10) },
          ]} />
        </section>
      )}

      {tab === 'calendar' && (
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">Academic Calendar & Holidays</h2>
            {canWrite && <button className="btn btn-primary text-xs" onClick={() => setModal('event')}>+ Add event</button>}
          </div>
          <DataTable rows={eventsRes.data?.items ?? []} empty={{ title: 'No calendar events yet' }} columns={[
            { label: 'Title', render: (r) => r.title },
            { label: 'Type', render: (r) => <span className="capitalize">{r.type}</span> },
            { label: 'Start', render: (r) => r.startDate?.slice(0, 10) },
            { label: 'End', render: (r) => r.endDate?.slice(0, 10) ?? '—' },
          ]} />
        </section>
      )}

      {modal === 'class' && (
        <Modal title="Add class" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submitForm('/school/academics/classes', { name: f.get('name'), numericLevel: Number(f.get('numericLevel') || 0) }, classesRes.reload, 'Class created');
          }} className="space-y-3">
            <Field label="Class name *" name="name" required placeholder="e.g. Grade 10" />
            <Field label="Numeric level" name="numericLevel" type="number" defaultValue={10} />
            <button className="btn btn-primary w-full" disabled={busy}>Create class</button>
          </form>
        </Modal>
      )}

      {modal === 'section' && (
        <Modal title="Add section" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submitForm('/school/academics/sections', {
              classId: f.get('classId'),
              name: f.get('name'),
              classTeacherId: f.get('classTeacherId') || null,
              capacity: Number(f.get('capacity') || 40),
            }, sectionsRes.reload, 'Section created');
          }} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Class *</span>
              <select className="input" name="classId" required>{classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
            </label>
            <Field label="Section name *" name="name" required placeholder="e.g. A" />
            <label className="block"><span className="mb-1 block text-sm font-medium">Class teacher</span>
              <select className="input" name="classTeacherId"><option value="">None</option>{staffList.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
            </label>
            <Field label="Capacity" name="capacity" type="number" defaultValue={40} />
            <button className="btn btn-primary w-full" disabled={busy}>Create section</button>
          </form>
        </Modal>
      )}

      {modal === 'dept' && (
        <Modal title="Add department" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submitForm('/school/academics/departments', { name: f.get('name'), code: f.get('code') }, deptsRes.reload, 'Department created');
          }} className="space-y-3">
            <Field label="Department name *" name="name" required placeholder="e.g. Science" />
            <Field label="Code" name="code" placeholder="e.g. SCI" />
            <button className="btn btn-primary w-full" disabled={busy}>Create department</button>
          </form>
        </Modal>
      )}

      {modal === 'subject' && (
        <Modal title="Add subject" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submitForm('/school/academics/subjects', {
              name: f.get('name'), code: f.get('code'), departmentId: f.get('departmentId') || null, type: f.get('type'),
            }, subjectsRes.reload, 'Subject created');
          }} className="space-y-3">
            <Field label="Subject name *" name="name" required placeholder="e.g. Mathematics" />
            <Field label="Code" name="code" placeholder="e.g. MATH101" />
            <label className="block"><span className="mb-1 block text-sm font-medium">Type</span>
              <select className="input" name="type"><option value="core">Core</option><option value="elective">Elective</option><option value="practical">Practical</option></select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Department</span>
              <select className="input" name="departmentId"><option value="">None</option>{depts.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</select>
            </label>
            <button className="btn btn-primary w-full" disabled={busy}>Create subject</button>
          </form>
        </Modal>
      )}

      {modal === 'session' && (
        <Modal title="Add academic session" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submitForm('/school/academics/sessions', {
              name: f.get('name'), startDate: f.get('startDate'), endDate: f.get('endDate'), isCurrent: f.get('isCurrent') === 'on',
            }, sessionsRes.reload, 'Session created');
          }} className="space-y-3">
            <Field label="Session (YYYY-YY) *" name="name" required placeholder="2026-27" />
            <Field label="Start date *" name="startDate" type="date" required />
            <Field label="End date *" name="endDate" type="date" required />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="isCurrent" /> Set as current session</label>
            <button className="btn btn-primary w-full" disabled={busy}>Create session</button>
          </form>
        </Modal>
      )}

      {modal === 'timetable' && (
        <Modal title="Set day timetable" onClose={() => setModal(null)}>
          <form onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            setBusy(true);
            try {
              await api.put('/school/academics/timetables', {
                classId: f.get('classId'),
                sectionId: f.get('sectionId'),
                dayOfWeek: f.get('dayOfWeek'),
                periods: [{
                  periodNumber: Number(f.get('periodNumber') || 1),
                  startTime: f.get('startTime') || '09:00',
                  endTime: f.get('endTime') || '09:45',
                  subjectId: f.get('subjectId'),
                  teacherId: f.get('teacherId') || null,
                }],
              });
              toast('Timetable saved');
              setModal(null);
              timetablesRes.reload();
            } catch (err) {
              toast(errorText(err), 'error');
            } finally {
              setBusy(false);
            }
          }} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Class *</span>
              <select className="input" name="classId" required>{classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Section *</span>
              <select className="input" name="sectionId" required>{sections.map((s) => <option key={s._id} value={s._id}>{s.classId?.name} - {s.name}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Day *</span>
              <select className="input" name="dayOfWeek">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <option key={d} value={d}>{d}</option>)}</select>
            </label>
            <Field label="Period #" name="periodNumber" type="number" defaultValue={1} />
            <div className="grid grid-cols-2 gap-2">
              <Field label="Start" name="startTime" defaultValue="09:00" />
              <Field label="End" name="endTime" defaultValue="09:45" />
            </div>
            <label className="block"><span className="mb-1 block text-sm font-medium">Subject *</span>
              <select className="input" name="subjectId" required>{subjects.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Teacher</span>
              <select className="input" name="teacherId"><option value="">Unassigned</option>{staffList.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
            </label>
            <button className="btn btn-primary w-full" disabled={busy}>Save timetable</button>
          </form>
        </Modal>
      )}

      {modal === 'exam' && (
        <Modal title="Create examination" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submitForm('/school/academics/examinations', {
              name: f.get('name'), type: f.get('type'), startDate: f.get('startDate'), endDate: f.get('endDate'),
            }, examsRes.reload, 'Examination created');
          }} className="space-y-3">
            <Field label="Exam name *" name="name" required placeholder="Mid-Term 2026" />
            <label className="block"><span className="mb-1 block text-sm font-medium">Type</span>
              <select className="input" name="type"><option value="unit">Unit</option><option value="midterm">Midterm</option><option value="final">Final</option><option value="practical">Practical</option></select>
            </label>
            <Field label="Start date *" name="startDate" type="date" required />
            <Field label="End date *" name="endDate" type="date" required />
            <button className="btn btn-primary w-full" disabled={busy}>Create exam</button>
          </form>
        </Modal>
      )}

      {modal === 'result' && (
        <Modal title="Enter exam marks" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submitForm('/school/academics/results', {
              examinationId: f.get('examinationId'),
              studentId: f.get('studentId'),
              classId: f.get('classId'),
              subjectId: f.get('subjectId'),
              marksObtained: Number(f.get('marksObtained')),
              maxMarks: Number(f.get('maxMarks') || 100),
            }, resultsRes.reload, 'Marks saved');
          }} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Examination *</span>
              <select className="input" name="examinationId" required>{exams.map((x) => <option key={x._id} value={x._id}>{x.name}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Student *</span>
              <select className="input" name="studentId" required>{students.map((s) => <option key={s._id} value={s._id}>{s.fullName} ({s.studentCode})</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Class *</span>
              <select className="input" name="classId" required>{classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Subject *</span>
              <select className="input" name="subjectId" required>{subjects.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Marks obtained *" name="marksObtained" type="number" required />
              <Field label="Max marks" name="maxMarks" type="number" defaultValue={100} />
            </div>
            <button className="btn btn-primary w-full" disabled={busy}>Save marks</button>
          </form>
        </Modal>
      )}

      {modal === 'homework' && (
        <Modal title="Assign homework" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submitForm('/school/academics/homework', {
              classId: f.get('classId'), subjectId: f.get('subjectId'), title: f.get('title'), description: f.get('description'), dueDate: f.get('dueDate'),
            }, homeworkRes.reload, 'Homework assigned');
          }} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Class *</span>
              <select className="input" name="classId" required>{classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Subject *</span>
              <select className="input" name="subjectId" required>{subjects.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
            </label>
            <Field label="Title *" name="title" required />
            <Field label="Description" name="description" />
            <Field label="Due date *" name="dueDate" type="date" required />
            <button className="btn btn-primary w-full" disabled={busy}>Assign</button>
          </form>
        </Modal>
      )}

      {modal === 'event' && (
        <Modal title="Add calendar event" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submitForm('/school/academics/events', {
              title: f.get('title'), type: f.get('type'), startDate: f.get('startDate'), endDate: f.get('endDate') || null, description: f.get('description'),
            }, eventsRes.reload, 'Event added');
          }} className="space-y-3">
            <Field label="Title *" name="title" required />
            <label className="block"><span className="mb-1 block text-sm font-medium">Type</span>
              <select className="input" name="type"><option value="event">Event</option><option value="holiday">Holiday</option><option value="exam">Exam</option><option value="meeting">Meeting</option></select>
            </label>
            <Field label="Start date *" name="startDate" type="date" required />
            <Field label="End date" name="endDate" type="date" />
            <Field label="Description" name="description" />
            <button className="btn btn-primary w-full" disabled={busy}>Save event</button>
          </form>
        </Modal>
      )}
    </>
  );
}

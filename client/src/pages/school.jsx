import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errorText } from '../api.js';
import { Credentials, DataTable, Empty, ErrorBox, Field, Modal, PageHeader, Pagination, Skeleton, Stat, useFetch, useToast } from '../ui.jsx';
import { ActivityList, AuditTable } from './shared.jsx';

const ROLE_LABELS = {
  principal: 'Principal', vice_principal: 'Vice Principal', school_admin: 'School Administrator', accountant: 'Accountant',
  hr_manager: 'HR Manager', teacher: 'Teacher', librarian: 'Librarian', transport_manager: 'Transport Manager',
  inventory_manager: 'Inventory Manager', maintenance_staff: 'Maintenance Staff',
};
// Used only to hide controls; the server enforces the same ranking.
const RANK = { principal: 90, vice_principal: 80, school_admin: 70, accountant: 50, hr_manager: 50, teacher: 40, librarian: 40, transport_manager: 40, inventory_manager: 40, maintenance_staff: 30 };

export function Dashboard() {
  const { data, error, loading, reload } = useFetch('/school/dashboard');
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading) return <Skeleton />;
  return (
    <>
      <PageHeader title="Dashboard" />
      {data.alerts.map((a) => (
        <p key={a.message} className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">{a.message}</p>
      ))}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total students" value={data.totalStudents ?? 0} />
        <Stat label="Teaching staff" value={data.totalTeachingStaff ?? 0} />
        <Stat label="Non-teaching staff" value={data.totalNonTeachingStaff ?? 0} />
        <Stat label="Classes / Sections" value={`${data.totalClasses ?? 0} / ${data.totalSections ?? 0}`} />
        <Stat label="Buildings / Classrooms" value={`${data.totalBuildings ?? 0} / ${data.totalClassrooms ?? 0}`} />
        <Stat label="Assets & appliances" value={data.totalAssets ?? 0} />
        <Stat label="Pending fees" value={(data.pendingFees ?? 0).toLocaleString()} />
        <Stat label="Monthly fee collection" value={(data.monthlyFeeCollection ?? 0).toLocaleString()} />
        <Stat label="Open maintenance" value={data.maintenanceRequests ?? 0} note={`${data.lowStockItems ?? 0} low-stock item(s)`} />
        <Stat label="Student attendance today" value={`${data.studentAttendanceToday?.present ?? 0} / ${data.studentAttendanceToday?.total ?? 0}`} />
        <Stat label="Staff attendance today" value={`${data.staffAttendanceToday?.present ?? 0} / ${data.staffAttendanceToday?.total ?? 0}`} />
        <Stat label="Departments" value={data.totalDepartments ?? 0} />
        <Stat label="Profile complete" value={`${data.profile.percent}%`} note={`${data.totalUsers} user account(s)`} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold">Accounts by role</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart layout="vertical" data={data.usersByRole.map((r) => ({ name: ROLE_LABELS[r.role] ?? r.role, count: r.count }))}>
                <XAxis type="number" allowDecimals={false} fontSize={12} stroke="#94a3b8" />
                <YAxis type="category" dataKey="name" width={130} fontSize={12} stroke="#94a3b8" />
                <Tooltip cursor={{ fillOpacity: 0.1 }} contentStyle={{ color: '#0f172a', borderRadius: 8 }} />
                <Bar dataKey="count" name="Accounts" fill="#6366f1" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold">Recent activity</h2>
          <ActivityList items={data.recentActivity} />
        </section>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold">Upcoming examinations</h2>
          {data.upcomingExams?.length ? (
            <ul className="space-y-2 text-sm">
              {data.upcomingExams.map((x) => (
                <li key={x._id} className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                  <span className="font-medium">{x.name}</span>
                  <span className="muted">{x.startDate?.slice(0, 10)}</span>
                </li>
              ))}
            </ul>
          ) : <Empty title="No upcoming examinations" />}
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold">Upcoming events</h2>
          {data.upcomingEvents?.length ? (
            <ul className="space-y-2 text-sm">
              {data.upcomingEvents.map((ev) => (
                <li key={ev._id} className="flex justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                  <span className="font-medium">{ev.title}</span>
                  <span className="muted">{ev.startDate?.slice(0, 10)}</span>
                </li>
              ))}
            </ul>
          ) : <Empty title="No upcoming events" />}
        </section>
      </div>
    </>
  );
}

// [path, label, type]
const PROFILE_FIELDS = [
  ['name', 'School name'], ['email', 'Email', 'email'], ['phone', 'Phone', 'tel'], ['website', 'Website', 'url'],
  ['address.line1', 'Address line 1'], ['address.line2', 'Address line 2'], ['address.city', 'City'], ['address.state', 'State'],
  ['address.postalCode', 'Postal code'], ['address.country', 'Country'],
  ['vicePrincipal.name', 'Vice principal name'], ['vicePrincipal.phone', 'Vice principal phone', 'tel'], ['vicePrincipal.email', 'Vice principal email', 'email'],
  ['registrationNumber', 'Registration number'], ['affiliationNumber', 'Affiliation number'], ['affiliationBoard', 'Affiliation board'],
  ['establishedYear', 'Established year', 'number'], ['academicSession', 'Academic session (2026-27)'],
  ['timings.opens', 'Opens at', 'time'], ['timings.closes', 'Closes at', 'time'],
  ['totalBuildings', 'Total buildings', 'number'], ['totalFloors', 'Total floors', 'number'], ['landAreaSqM', 'Land area (m²)', 'number'],
];
const get = (object, path) => path.split('.').reduce((o, k) => o?.[k], object);

function ProfileForm({ school, principal }) {
  const toast = useToast();
  const canEdit = useSelector((s) => s.auth.user.permissions.includes('school:profile:write'));
  const [busy, setBusy] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const body = {};
    for (const [path, , type] of PROFILE_FIELDS) {
      const raw = form.get(path).trim();
      const value = type === 'number' ? (raw === '' ? null : Number(raw)) : raw;
      const [a, b] = path.split('.');
      if (b) (body[a] ??= {})[b] = value;
      else if (!(a === 'name' && !value)) body[a] = value;
    }
    body.facilities = form.get('facilities').split(',').map((s) => s.trim()).filter(Boolean);
    body.emergencyContacts = form.get('emergencyName') || form.get('emergencyPhone')
      ? [{ name: form.get('emergencyName'), phone: form.get('emergencyPhone') }, ...(school.emergencyContacts?.slice(1) ?? [])]
      : [];
    setBusy(true);
    try {
      await api.patch('/school/profile', body);
      toast('Profile saved');
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="card">
      <p className="muted mb-4">Principal: {principal?.name} ({principal?.email})</p>
      <fieldset disabled={!canEdit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PROFILE_FIELDS.map(([path, text, type = 'text']) => (
          <Field key={path} label={text} name={path} type={type} step={type === 'number' ? 'any' : undefined} defaultValue={get(school, path) ?? ''} />
        ))}
        <Field className="sm:col-span-2 lg:col-span-3" label="Facilities (comma separated)" name="facilities" defaultValue={school.facilities?.join(', ')} />
        <Field label="Emergency contact name" name="emergencyName" defaultValue={school.emergencyContacts?.[0]?.name} />
        <Field label="Emergency contact phone" name="emergencyPhone" type="tel" defaultValue={school.emergencyContacts?.[0]?.phone} />
      </fieldset>
      {canEdit && <button className="btn btn-primary mt-5 w-full sm:w-auto" disabled={busy}>Save profile</button>}
    </form>
  );
}

export function Profile() {
  const { data, error, loading, reload } = useFetch('/school/profile');
  return (
    <>
      <PageHeader title="School profile" subtitle={data?.school.schoolCode} />
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading ? <Skeleton /> : <ProfileForm {...data} />}
    </>
  );
}

export function Users() {
  const me = useSelector((s) => s.auth.user);
  const toast = useToast();
  const [query, setQuery] = useState({ page: 1, limit: 10 });
  const [creating, setCreating] = useState(false);
  const [credentials, setCredentials] = useState(null);
  const { data, error, loading, reload } = useFetch('/school/users', query);
  const canWrite = me.permissions.includes('school:users:write');
  const assignable = Object.keys(RANK).filter((r) => r !== 'principal' && RANK[r] < RANK[me.role]);

  const create = async (event) => {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.target));
    try {
      const res = await api.post('/school/users', body);
      setCreating(false);
      setCredentials({ email: res.data.user.email, temporaryPassword: res.data.temporaryPassword });
      reload();
    } catch (e) {
      toast(errorText(e), 'error');
    }
  };
  const toggle = async (user) => {
    if (user.isActive && !window.confirm(`Disable ${user.name}? They will be signed out.`)) return;
    try {
      await api.patch(`/school/users/${user._id}`, { isActive: !user.isActive });
      toast(user.isActive ? 'Account disabled' : 'Account enabled');
      reload();
    } catch (e) {
      toast(errorText(e), 'error');
    }
  };
  const reset = async (user) => {
    if (!window.confirm(`Reset the password for ${user.name}?`)) return;
    try {
      const res = await api.post(`/school/users/${user._id}/reset-password`);
      setCredentials({ email: user.email, temporaryPassword: res.data.temporaryPassword });
    } catch (e) {
      toast(errorText(e), 'error');
    }
  };

  return (
    <>
      <PageHeader title="Users">{canWrite && <button className="btn btn-primary" onClick={() => setCreating(true)}>Add user</button>}</PageHeader>
      <div className="card">
        <form className="mb-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); const search = e.target.search.value.trim(); setQuery({ ...query, page: 1, search: search || undefined }); }}>
          <input className="input" name="search" placeholder="Search name or email" aria-label="Search" />
          <button className="btn btn-ghost">Search</button>
        </form>
        {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Skeleton /> : (
          <>
            <DataTable
              rows={data.items}
              empty={{ title: 'No users found' }}
              columns={[
                { label: 'Name', render: (u) => u.name },
                { label: 'Email', render: (u) => u.email },
                { label: 'Role', render: (u) => ROLE_LABELS[u.role] ?? u.role },
                { label: 'State', render: (u) => (u.isActive ? 'Active' : 'Disabled') },
                { label: 'Actions', render: (u) => (canWrite && RANK[u.role] < RANK[me.role] ? (
                  <span className="inline-flex flex-wrap justify-end gap-2">
                    <button className="btn btn-ghost" onClick={() => toggle(u)}>{u.isActive ? 'Disable' : 'Enable'}</button>
                    <button className="btn btn-ghost" onClick={() => reset(u)}>Reset password</button>
                  </span>
                ) : '—') },
              ]}
            />
            <Pagination data={data} onPage={(page) => setQuery({ ...query, page })} />
          </>
        )}
      </div>
      {creating && (
        <Modal title="Add user" onClose={() => setCreating(false)}>
          <form onSubmit={create} className="space-y-3">
            <Field label="Full name" name="name" required />
            <Field label="Email" name="email" type="email" required />
            <Field label="Phone" name="phone" type="tel" />
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Role</span>
              <select className="input" name="role" required>{assignable.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
            </label>
            <button className="btn btn-primary w-full">Create account</button>
          </form>
        </Modal>
      )}
      {credentials && <Credentials credentials={credentials} onClose={() => setCredentials(null)} />}
    </>
  );
}

export const SchoolAudit = () => <AuditTable url="/school/audit-logs" />;

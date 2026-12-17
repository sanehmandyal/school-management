import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, errorText } from '../api.js';
import { Badge, Credentials, DataTable, ErrorBox, Field, Modal, PageHeader, Pagination, Skeleton, Stat, dateTime, useFetch, useToast } from '../ui.jsx';
import { ActivityList, AuditTable } from './shared.jsx';

export function Overview() {
  const { data, error, loading, reload } = useFetch('/platform/analytics');
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (loading) return <Skeleton />;
  return (
    <>
      <PageHeader title="Platform overview" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Schools" value={data.totalSchools} />
        <Stat label="Active" value={data.statusCounts.active} />
        <Stat label="Awaiting approval" value={data.statusCounts.pending} />
        <Stat label="School users" value={data.totalUsers} note={data.storageBytes != null ? `${(data.storageBytes / 1048576).toFixed(1)} MB database` : undefined} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold">New schools, last 6 months</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={data.registrations}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="month" fontSize={12} stroke="#94a3b8" />
                <YAxis allowDecimals={false} fontSize={12} width={28} stroke="#94a3b8" />
                <Tooltip cursor={{ fillOpacity: 0.1 }} contentStyle={{ color: '#0f172a', borderRadius: 8 }} />
                <Bar dataKey="count" name="Schools" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold">Recent activity</h2>
          <ActivityList items={data.recentActivity} />
        </section>
      </div>
    </>
  );
}

function NewSchool({ onClose, onCreated }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    const v = Object.fromEntries(new FormData(event.target));
    setBusy(true);
    try {
      const { data } = await api.post('/platform/schools', {
        school: { name: v.schoolName, address: { city: v.city } },
        principal: { name: v.principalName, email: v.principalEmail, phone: v.principalPhone },
      });
      toast(`${data.school.schoolCode} created`);
      onCreated({ email: data.principal.email, temporaryPassword: data.temporaryPassword });
    } catch (e) {
      toast(errorText(e), 'error');
      setBusy(false);
    }
  };
  return (
    <Modal title="New school" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="School name" name="schoolName" required />
        <Field label="City" name="city" />
        <Field label="Principal name" name="principalName" required />
        <Field label="Principal email" name="principalEmail" type="email" required />
        <Field label="Principal phone" name="principalPhone" type="tel" />
        <button className="btn btn-primary w-full" disabled={busy}>Create school and principal</button>
      </form>
    </Modal>
  );
}

const ACTIONS = {
  pending: ['approve', 'reject'],
  active: ['suspend', 'deactivate', 'reset-principal-password'],
  suspended: ['activate', 'deactivate', 'reset-principal-password'],
  deactivated: ['activate', 'reset-principal-password'],
  rejected: [],
};
const label = (a) => a.replaceAll('-', ' ').replace(/^./, (c) => c.toUpperCase());

function SchoolDetail({ id, onClose, onChanged, onCredentials }) {
  const toast = useToast();
  const { data, error, loading, reload } = useFetch(`/platform/schools/${id}`);
  const [pending, setPending] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      const body = pending === 'reset-principal-password' ? {} : { reason };
      const res = await api.post(`/platform/schools/${id}/${pending}`, body);
      toast(`${label(pending)} done`);
      onChanged();
      if (res.data.credentials) onCredentials(res.data.credentials);
      else { setPending(null); reload(); }
    } catch (e) {
      toast(errorText(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={data?.school.name ?? 'School'} onClose={onClose}>
      {loading && <Skeleton />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm break-words">
            <dt className="muted">School ID</dt><dd className="font-mono">{data.school.schoolCode}</dd>
            <dt className="muted">Status</dt><dd><Badge value={data.school.status} /></dd>
            <dt className="muted">Principal</dt><dd>{data.principal?.name} ({data.principal?.email})</dd>
            <dt className="muted">Users</dt><dd>{data.userCount}</dd>
            <dt className="muted">Last sign-in</dt><dd>{dateTime(data.principal?.lastLoginAt)}</dd>
            <dt className="muted">Registered</dt><dd>{dateTime(data.school.createdAt)}</dd>
          </dl>
          {pending ? (
            <div className="mt-4 space-y-3 rounded-lg border border-slate-300 p-3 dark:border-slate-700">
              <p className="font-medium">{label(pending)}?</p>
              {pending !== 'reset-principal-password' && (
                <Field label="Reason (optional)" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
              )}
              <div className="flex gap-2">
                <button className="btn btn-primary" onClick={run} disabled={busy}>Confirm</button>
                <button className="btn btn-ghost" onClick={() => setPending(null)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {ACTIONS[data.school.status].map((a) => (
                <button key={a} className={`btn ${['reject', 'suspend', 'deactivate'].includes(a) ? 'btn-danger' : 'btn-ghost'}`} onClick={() => setPending(a)}>{label(a)}</button>
              ))}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}

export function Schools() {
  const [query, setQuery] = useState({ page: 1, limit: 10, sort: '-createdAt' });
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [creating, setCreating] = useState(false);
  const [credentials, setCredentials] = useState(null);
  const { data, error, loading, reload } = useFetch('/platform/schools', query);

  useEffect(() => {
    const timer = setTimeout(() => setQuery((q) => ((q.search ?? '') === search ? q : { ...q, search: search || undefined, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const set = (key) => (e) => setQuery((q) => ({ ...q, [key]: e.target.value || undefined, page: 1 }));
  return (
    <>
      <PageHeader title="Schools"><button className="btn btn-primary" onClick={() => setCreating(true)}>New school</button></PageHeader>
      <div className="card">
        <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
          <input className="input" placeholder="Search name or School ID" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="input" aria-label="Status" onChange={set('status')}>
            <option value="">All statuses</option>
            {Object.keys(ACTIONS).map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
          <select className="input" aria-label="Sort" onChange={set('sort')}>
            <option value="-createdAt">Newest</option><option value="createdAt">Oldest</option>
            <option value="name">Name A–Z</option><option value="-name">Name Z–A</option>
          </select>
        </div>
        {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Skeleton /> : (
          <>
            <DataTable
              rows={data.items}
              empty={{ title: 'No schools found', hint: 'Create one or change the filters.' }}
              columns={[
                { label: 'School ID', render: (s) => <span className="font-mono">{s.schoolCode}</span> },
                { label: 'Name', render: (s) => s.name },
                { label: 'City', render: (s) => s.address?.city || '—' },
                { label: 'Status', render: (s) => <Badge value={s.status} /> },
                { label: '', render: (s) => <button className="btn btn-ghost" onClick={() => setSelected(s._id)}>Manage</button> },
              ]}
            />
            <Pagination data={data} onPage={(page) => setQuery((q) => ({ ...q, page }))} />
          </>
        )}
      </div>
      {creating && <NewSchool onClose={() => setCreating(false)} onCreated={(c) => { setCreating(false); setCredentials(c); reload(); }} />}
      {selected && <SchoolDetail id={selected} onClose={() => setSelected(null)} onChanged={reload} onCredentials={(c) => { setSelected(null); setCredentials(c); }} />}
      {credentials && <Credentials credentials={credentials} onClose={() => setCredentials(null)} />}
    </>
  );
}

export const PlatformAudit = () => <AuditTable url="/platform/audit-logs" />;

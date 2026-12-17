import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, ErrorBox, Field, Modal, PageHeader, Pagination, Skeleton, useFetch, useToast } from '../ui.jsx';

const CATEGORIES = [
  'furniture', 'fan', 'ac', 'electrical', 'plumbing', 'water_leakage',
  'equipment', 'building', 'laboratory', 'cleaning', 'other',
];

export function MaintenancePage() {
  const toast = useToast();
  const canWrite = useSelector((s) => s.auth.user.permissions.includes('school:maintenance:write'));
  const [query, setQuery] = useState({ page: 1, status: '', priority: '' });
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== ''));
  const res = useFetch('/school/maintenance', params);
  const buildingsRes = useFetch('/school/infrastructure/buildings');
  const roomsRes = useFetch('/school/infrastructure/rooms');
  const assetsRes = useFetch('/school/assets', { limit: 100 });
  const staffRes = useFetch('/school/staff', { limit: 100 });

  const buildings = buildingsRes.data?.items ?? [];
  const rooms = roomsRes.data?.items ?? [];
  const assets = assetsRes.data?.items ?? [];
  const staffList = staffRes.data?.items ?? [];

  const createRequest = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      await api.post('/school/maintenance', {
        category: f.get('category'),
        buildingId: f.get('buildingId') || null,
        roomId: f.get('roomId') || null,
        assetId: f.get('assetId') || null,
        priority: f.get('priority'),
        description: f.get('description'),
      });
      toast('Maintenance request submitted');
      setModal(null);
      res.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const updateRequest = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      await api.patch(`/school/maintenance/${modal.edit._id}`, {
        status: f.get('status'),
        assignedTechnicianId: f.get('assignedTechnicianId') || null,
        repairCost: Number(f.get('repairCost') || 0),
        completionDetails: f.get('completionDetails') || undefined,
      });
      toast('Request updated');
      setModal(null);
      res.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Maintenance & Repairs" subtitle="Report issues, assign technicians & auto-sync asset history">
        {canWrite && <button className="btn btn-primary" onClick={() => setModal('add')}>+ Report issue</button>}
      </PageHeader>

      <div className="card mb-4 flex flex-wrap gap-3">
        <select className="input w-44" value={query.status} onChange={(e) => setQuery({ ...query, page: 1, status: e.target.value })}>
          <option value="">All statuses</option>
          {['pending', 'approved', 'assigned', 'in_progress', 'completed', 'rejected'].map((s) => (
            <option key={s} value={s}>{s.replace('_', ' ')}</option>
          ))}
        </select>
        <select className="input w-40" value={query.priority} onChange={(e) => setQuery({ ...query, page: 1, priority: e.target.value })}>
          <option value="">All priorities</option>
          {['low', 'medium', 'high', 'urgent'].map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>

      {res.error ? <ErrorBox message={res.error} onRetry={res.reload} /> : res.loading ? <Skeleton /> : (
        <div className="card">
          <DataTable
            rows={res.data.items}
            empty={{ title: 'No maintenance requests' }}
            columns={[
              { label: 'Code', render: (r) => <span className="font-mono text-xs">{r.requestCode}</span> },
              { label: 'Issue', render: (r) => <><p className="font-medium capitalize">{r.category.replace('_', ' ')}</p><p className="muted">{r.description}</p></> },
              { label: 'Location / Asset', render: (r) => `${r.roomId ? `Room ${r.roomId.roomNumber}` : r.buildingId?.name ?? '—'}${r.assetId ? ` · ${r.assetId.name}` : ''}` },
              { label: 'Priority', render: (r) => <Badge value={r.priority === 'urgent' || r.priority === 'high' ? 'suspended' : 'pending'} /> },
              { label: 'Status', render: (r) => <Badge value={r.status === 'completed' ? 'active' : r.status === 'rejected' ? 'suspended' : 'pending'} /> },
              ...(canWrite ? [{ label: 'Actions', render: (r) => <button className="btn btn-ghost text-xs" onClick={() => setModal({ edit: r })}>Update</button> }] : []),
            ]}
          />
          <Pagination data={res.data} onPage={(page) => setQuery({ ...query, page })} />
        </div>
      )}

      {modal === 'add' && (
        <Modal title="Report maintenance issue" onClose={() => setModal(null)}>
          <form onSubmit={createRequest} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <label className="block"><span className="mb-1 block text-sm font-medium">Category</span>
                <select className="input" name="category">{CATEGORIES.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}</select>
              </label>
              <label className="block"><span className="mb-1 block text-sm font-medium">Priority</span>
                <select className="input" name="priority" defaultValue="medium"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select>
              </label>
            </div>
            <label className="block"><span className="mb-1 block text-sm font-medium">Building</span>
              <select className="input" name="buildingId"><option value="">None</option>{buildings.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Room</span>
              <select className="input" name="roomId"><option value="">None</option>{rooms.map((rm) => <option key={rm._id} value={rm._id}>Room {rm.roomNumber}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Related asset</span>
              <select className="input" name="assetId"><option value="">None</option>{assets.map((a) => <option key={a._id} value={a._id}>{a.name} ({a.assetCode})</option>)}</select>
            </label>
            <Field label="Problem description *" name="description" required />
            <button className="btn btn-primary w-full" disabled={busy}>Submit request</button>
          </form>
        </Modal>
      )}

      {modal?.edit && (
        <Modal title={`Update ${modal.edit.requestCode}`} onClose={() => setModal(null)}>
          <form onSubmit={updateRequest} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Status</span>
              <select className="input" name="status" defaultValue={modal.edit.status}>
                {['pending', 'approved', 'assigned', 'in_progress', 'completed', 'rejected'].map((s) => (
                  <option key={s} value={s}>{s.replace('_', ' ')}</option>
                ))}
              </select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Assign technician</span>
              <select className="input" name="assignedTechnicianId" defaultValue={modal.edit.assignedTechnicianId?._id ?? ''}>
                <option value="">Unassigned</option>
                {staffList.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </label>
            <Field label="Repair cost" name="repairCost" type="number" defaultValue={modal.edit.repairCost ?? 0} />
            <Field label="Completion details" name="completionDetails" defaultValue={modal.edit.completionDetails} />
            <button className="btn btn-primary w-full" disabled={busy}>Save update</button>
          </form>
        </Modal>
      )}
    </>
  );
}

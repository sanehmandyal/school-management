import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, Field, Modal, PageHeader, Skeleton, useFetch, useToast } from '../ui.jsx';

const ROOM_TYPES = [
  'classroom', 'laboratory', 'computer_lab', 'library', 'staff_room',
  'principal_office', 'admin_office', 'medical_room', 'activity_room',
  'examination_room', 'storage_room', 'washroom', 'conference_room',
];

export function InfrastructurePage() {
  const toast = useToast();
  const canWrite = useSelector((s) => s.auth.user.permissions.includes('school:infrastructure:write'));
  const [tab, setTab] = useState('buildings');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const bldRes = useFetch('/school/infrastructure/buildings');
  const flrRes = useFetch('/school/infrastructure/floors');
  const rmRes = useFetch('/school/infrastructure/rooms');
  const classesRes = useFetch('/school/academics/classes');
  const deptsRes = useFetch('/school/academics/departments');

  const buildings = bldRes.data?.items ?? [];
  const floors = flrRes.data?.items ?? [];
  const rooms = rmRes.data?.items ?? [];
  const classes = classesRes.data?.items ?? [];
  const depts = deptsRes.data?.items ?? [];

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
      <PageHeader title="Infrastructure" subtitle="Buildings, floors, classrooms & facility rooms">
        {canWrite && tab === 'buildings' && <button className="btn btn-primary" onClick={() => setModal('building')}>+ Add building</button>}
        {canWrite && tab === 'floors' && <button className="btn btn-primary" onClick={() => setModal('floor')}>+ Add floor</button>}
        {canWrite && tab === 'rooms' && <button className="btn btn-primary" onClick={() => setModal('room')}>+ Add room</button>}
      </PageHeader>

      <div className="mb-4 flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {[['buildings', 'Buildings'], ['floors', 'Floors'], ['rooms', 'Rooms']].map(([k, label]) => (
          <button key={k} className={`btn ${tab === k ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      {tab === 'buildings' && (
        <div className="card">
          {bldRes.loading ? <Skeleton /> : (
            <DataTable rows={buildings} empty={{ title: 'No buildings registered yet' }} columns={[
              { label: 'Code', render: (r) => <span className="font-mono text-xs">{r.buildingCode}</span> },
              { label: 'Name', render: (r) => r.name },
              { label: 'Type', render: (r) => <span className="capitalize">{r.buildingType}</span> },
              { label: 'Floors', render: (r) => r.totalFloors },
              { label: 'Condition', render: (r) => <Badge value={r.condition === 'good' ? 'active' : r.condition === 'critical' ? 'suspended' : 'pending'} /> },
            ]} />
          )}
        </div>
      )}

      {tab === 'floors' && (
        <div className="card">
          {flrRes.loading ? <Skeleton /> : (
            <DataTable rows={floors} empty={{ title: 'No floors added yet' }} columns={[
              { label: 'Code', render: (r) => <span className="font-mono text-xs">{r.floorCode}</span> },
              { label: 'Building', render: (r) => r.buildingId?.name ?? '—' },
              { label: 'Floor #', render: (r) => r.floorNumber },
              { label: 'Name', render: (r) => r.name || '—' },
              { label: 'Condition', render: (r) => <Badge value={r.condition === 'good' ? 'active' : 'pending'} /> },
            ]} />
          )}
        </div>
      )}

      {tab === 'rooms' && (
        <div className="card">
          {rmRes.loading ? <Skeleton /> : (
            <DataTable rows={rooms} empty={{ title: 'No rooms added yet' }} columns={[
              { label: 'Code', render: (r) => <span className="font-mono text-xs">{r.roomCode}</span> },
              { label: 'Room #', render: (r) => r.roomNumber },
              { label: 'Building / Floor', render: (r) => `${r.buildingId?.name ?? '—'} · F${r.floorId?.floorNumber ?? '—'}` },
              { label: 'Type', render: (r) => <span className="capitalize">{r.roomType.replace('_', ' ')}</span> },
              { label: 'Capacity', render: (r) => r.capacity },
              { label: 'Assigned', render: (r) => r.classId?.name ?? r.departmentId?.name ?? '—' },
              { label: 'Status', render: (r) => <Badge value={r.occupancyStatus === 'available' ? 'active' : r.occupancyStatus === 'occupied' ? 'pending' : 'suspended'} /> },
            ]} />
          )}
        </div>
      )}

      {modal === 'building' && (
        <Modal title="Add building" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submit('/school/infrastructure/buildings', {
              name: f.get('name'), buildingType: f.get('buildingType'), totalFloors: Number(f.get('totalFloors') || 1), condition: f.get('condition'),
            }, bldRes.reload, 'Building created');
          }} className="space-y-3">
            <Field label="Building name *" name="name" required placeholder="Main Academic Block" />
            <label className="block"><span className="mb-1 block text-sm font-medium">Type</span>
              <select className="input" name="buildingType">
                {['academic', 'administrative', 'hostel', 'library', 'sports', 'utility', 'other'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <Field label="Total floors" name="totalFloors" type="number" defaultValue={3} />
            <label className="block"><span className="mb-1 block text-sm font-medium">Condition</span>
              <select className="input" name="condition"><option value="good">Good</option><option value="fair">Fair</option><option value="needs_repair">Needs repair</option><option value="critical">Critical</option></select>
            </label>
            <button className="btn btn-primary w-full" disabled={busy}>Create building</button>
          </form>
        </Modal>
      )}

      {modal === 'floor' && (
        <Modal title="Add floor" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submit('/school/infrastructure/floors', {
              buildingId: f.get('buildingId'), floorNumber: Number(f.get('floorNumber')), name: f.get('name') || undefined,
            }, flrRes.reload, 'Floor added');
          }} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Building *</span>
              <select className="input" name="buildingId" required>{buildings.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select>
            </label>
            <Field label="Floor number *" name="floorNumber" type="number" required defaultValue={1} />
            <Field label="Floor name" name="name" placeholder="First Floor" />
            <button className="btn btn-primary w-full" disabled={busy}>Add floor</button>
          </form>
        </Modal>
      )}

      {modal === 'room' && (
        <Modal title="Add room" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submit('/school/infrastructure/rooms', {
              buildingId: f.get('buildingId'),
              floorId: f.get('floorId'),
              roomNumber: f.get('roomNumber'),
              roomType: f.get('roomType'),
              capacity: Number(f.get('capacity') || 30),
              classId: f.get('classId') || null,
              departmentId: f.get('departmentId') || null,
            }, rmRes.reload, 'Room added');
          }} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Building *</span>
              <select className="input" name="buildingId" required>{buildings.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Floor *</span>
              <select className="input" name="floorId" required>{floors.map((fl) => <option key={fl._id} value={fl._id}>{fl.buildingId?.name} - Floor {fl.floorNumber}</option>)}</select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Room number *" name="roomNumber" required placeholder="101" />
              <Field label="Capacity" name="capacity" type="number" defaultValue={35} />
            </div>
            <label className="block"><span className="mb-1 block text-sm font-medium">Room type</span>
              <select className="input" name="roomType">{ROOM_TYPES.map((t) => <option key={t} value={t}>{t.replace('_', ' ')}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Assign class</span>
              <select className="input" name="classId"><option value="">None</option>{classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Assign department</span>
              <select className="input" name="departmentId"><option value="">None</option>{depts.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</select>
            </label>
            <button className="btn btn-primary w-full" disabled={busy}>Add room</button>
          </form>
        </Modal>
      )}
    </>
  );
}

import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, Field, Modal, PageHeader, Skeleton, useFetch, useToast } from '../ui.jsx';

export function TransportPage() {
  const toast = useToast();
  const canWrite = useSelector((s) => s.auth.user.permissions.includes('school:transport:write'));
  const [tab, setTab] = useState('vehicles');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const vehiclesRes = useFetch('/school/transport/vehicles');
  const routesRes = useFetch('/school/transport/routes');
  const staffRes = useFetch('/school/staff', { category: 'driver', limit: 100 });
  const studentsRes = useFetch('/school/students', { limit: 100 });

  const vehicles = vehiclesRes.data?.items ?? [];
  const routes = routesRes.data?.items ?? [];
  const drivers = staffRes.data?.items ?? [];
  const students = studentsRes.data?.items ?? [];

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
      <PageHeader title="Transport" subtitle="School buses, drivers, routes, stops, fuel logs & student assignments">
        {canWrite && tab === 'vehicles' && <button className="btn btn-primary" onClick={() => setModal('vehicle')}>+ Add vehicle</button>}
        {canWrite && tab === 'routes' && <button className="btn btn-primary" onClick={() => setModal('route')}>+ Add route</button>}
      </PageHeader>

      <div className="mb-4 flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        <button className={`btn ${tab === 'vehicles' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab('vehicles')}>Vehicles</button>
        <button className={`btn ${tab === 'routes' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab('routes')}>Routes & Students</button>
      </div>

      {tab === 'vehicles' && (
        <div className="card">
          {vehiclesRes.loading ? <Skeleton /> : (
            <DataTable rows={vehicles} empty={{ title: 'No vehicles registered yet' }} columns={[
              { label: 'Code', render: (r) => <span className="font-mono text-xs">{r.vehicleCode}</span> },
              { label: 'Reg #', render: (r) => <><p className="font-medium">{r.registrationNumber}</p><p className="muted">{r.model}</p></> },
              { label: 'Driver', render: (r) => r.driverId?.name ?? 'Unassigned' },
              { label: 'Capacity', render: (r) => r.capacity },
              { label: 'Status', render: (r) => <Badge value={r.status === 'active' ? 'active' : 'suspended'} /> },
              ...(canWrite ? [{ label: 'Actions', render: (r) => <button className="btn btn-ghost text-xs" onClick={() => setModal({ fuel: r })}>+ Fuel log</button> }] : []),
            ]} />
          )}
        </div>
      )}

      {tab === 'routes' && (
        <div className="card">
          <DataTable rows={routes} empty={{ title: 'No routes configured yet' }} columns={[
            { label: 'Code', render: (r) => <span className="font-mono text-xs">{r.routeCode}</span> },
            { label: 'Route', render: (r) => r.name },
            { label: 'Vehicle', render: (r) => r.vehicleId ? `${r.vehicleId.vehicleCode} (${r.vehicleId.registrationNumber})` : '—' },
            { label: 'Stops', render: (r) => r.stops?.map((s) => s.name).join(' → ') || '—' },
            { label: 'Students', render: (r) => r.assignedStudents?.length ?? 0 },
            ...(canWrite ? [{ label: 'Actions', render: (r) => <button className="btn btn-ghost text-xs" onClick={() => setModal({ assign: r })}>Assign student</button> }] : []),
          ]} />
        </div>
      )}

      {modal === 'vehicle' && (
        <Modal title="Add vehicle" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submit('/school/transport/vehicles', {
              registrationNumber: f.get('registrationNumber'),
              model: f.get('model'),
              capacity: Number(f.get('capacity') || 40),
              driverId: f.get('driverId') || null,
              conductorName: f.get('conductorName') || undefined,
            }, vehiclesRes.reload, 'Vehicle added');
          }} className="space-y-3">
            <Field label="Registration number *" name="registrationNumber" required placeholder="MH-12-AB-1234" />
            <Field label="Model" name="model" placeholder="Tata Starbus" />
            <Field label="Capacity" name="capacity" type="number" defaultValue={40} />
            <label className="block"><span className="mb-1 block text-sm font-medium">Driver</span>
              <select className="input" name="driverId"><option value="">Unassigned</option>{drivers.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</select>
            </label>
            <Field label="Conductor name" name="conductorName" />
            <button className="btn btn-primary w-full" disabled={busy}>Add vehicle</button>
          </form>
        </Modal>
      )}

      {modal?.fuel && (
        <Modal title={`Log fuel — ${modal.fuel.vehicleCode}`} onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submit(`/school/transport/vehicles/${modal.fuel._id}/fuel`, {
              liters: Number(f.get('liters')), cost: Number(f.get('cost')), odometer: Number(f.get('odometer') || 0),
            }, vehiclesRes.reload, 'Fuel logged');
          }} className="space-y-3">
            <Field label="Liters *" name="liters" type="number" step="any" required />
            <Field label="Cost *" name="cost" type="number" step="any" required />
            <Field label="Odometer (km)" name="odometer" type="number" />
            <button className="btn btn-primary w-full" disabled={busy}>Save fuel log</button>
          </form>
        </Modal>
      )}

      {modal === 'route' && (
        <Modal title="Add route" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            const stops = String(f.get('stops') || '').split(',').map((s) => s.trim()).filter(Boolean).map((name) => ({ name }));
            submit('/school/transport/routes', {
              name: f.get('name'), vehicleId: f.get('vehicleId') || null, stops,
            }, routesRes.reload, 'Route added');
          }} className="space-y-3">
            <Field label="Route name *" name="name" required placeholder="North City Express" />
            <label className="block"><span className="mb-1 block text-sm font-medium">Vehicle</span>
              <select className="input" name="vehicleId"><option value="">Unassigned</option>{vehicles.map((v) => <option key={v._id} value={v._id}>{v.vehicleCode} ({v.registrationNumber})</option>)}</select>
            </label>
            <Field label="Stops (comma separated)" name="stops" placeholder="Central Park, Main Square, School Gate" />
            <button className="btn btn-primary w-full" disabled={busy}>Create route</button>
          </form>
        </Modal>
      )}

      {modal?.assign && (
        <Modal title={`Assign student — ${modal.assign.name}`} onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submit(`/school/transport/routes/${modal.assign._id}/assign`, {
              studentId: f.get('studentId'), stopName: f.get('stopName'),
            }, routesRes.reload, 'Student assigned');
          }} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Student *</span>
              <select className="input" name="studentId" required>{students.map((s) => <option key={s._id} value={s._id}>{s.fullName} ({s.studentCode})</option>)}</select>
            </label>
            <Field label="Stop name *" name="stopName" required defaultValue={modal.assign.stops?.[0]?.name || ''} />
            <button className="btn btn-primary w-full" disabled={busy}>Assign</button>
          </form>
        </Modal>
      )}
    </>
  );
}

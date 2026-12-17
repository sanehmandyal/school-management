import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, ErrorBox, Field, Modal, PageHeader, Pagination, Skeleton, useFetch, useToast } from '../ui.jsx';

export function AssetsPage() {
  const toast = useToast();
  const canWrite = useSelector((s) => s.auth.user.permissions.includes('school:assets:write'));
  const [query, setQuery] = useState({ page: 1, search: '', group: '', status: '' });
  const [modal, setModal] = useState(null);
  const [qrData, setQrData] = useState(null);
  const [busy, setBusy] = useState(false);

  const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== ''));
  const assetsRes = useFetch('/school/assets', params);
  const roomsRes = useFetch('/school/infrastructure/rooms');
  const staffRes = useFetch('/school/staff', { limit: 100 });

  const rooms = roomsRes.data?.items ?? [];
  const staffList = staffRes.data?.items ?? [];

  const saveAsset = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = {
      name: f.get('name'),
      group: f.get('group'),
      category: f.get('category'),
      brand: f.get('brand') || undefined,
      modelNumber: f.get('modelNumber') || undefined,
      serialNumber: f.get('serialNumber') || undefined,
      purchasePrice: Number(f.get('purchasePrice') || 0),
      supplierName: f.get('supplierName') || undefined,
      roomId: f.get('roomId') || null,
      assignedStaffId: f.get('assignedStaffId') || null,
      condition: f.get('condition'),
      status: f.get('status'),
    };
    setBusy(true);
    try {
      if (modal?.edit) {
        await api.patch(`/school/assets/${modal.edit._id}`, body);
        toast('Asset updated');
      } else {
        await api.post('/school/assets', body);
        toast('Asset registered');
      }
      setModal(null);
      assetsRes.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const openQr = async (asset) => {
    try {
      const { data } = await api.get(`/school/assets/${asset._id}/qr`);
      setQrData({ asset, ...data });
      setModal('qr');
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  const logMaintenance = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      await api.post(`/school/assets/${modal.maint._id}/maintenance`, {
        description: f.get('description'),
        cost: Number(f.get('cost') || 0),
        status: f.get('status') || undefined,
      });
      toast('Maintenance logged');
      setModal(null);
      assetsRes.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const editing = modal?.edit;

  return (
    <>
      <PageHeader title="Assets & Appliances" subtitle="Furniture, electrical appliances, equipment, QR & barcode tracking">
        {canWrite && <button className="btn btn-primary" onClick={() => setModal('add')}>+ Add asset</button>}
      </PageHeader>

      <div className="card mb-4 flex flex-wrap gap-3">
        <input className="input flex-1 min-w-48" placeholder="Search asset name, code, serial, barcode…" value={query.search}
          onChange={(e) => setQuery({ ...query, page: 1, search: e.target.value })} />
        <select className="input w-44" value={query.group} onChange={(e) => setQuery({ ...query, page: 1, group: e.target.value })}>
          <option value="">All groups</option>
          <option value="furniture">Furniture</option>
          <option value="electrical_appliance">Electrical Appliance</option>
          <option value="other">Other Equipment</option>
        </select>
        <select className="input w-44" value={query.status} onChange={(e) => setQuery({ ...query, page: 1, status: e.target.value })}>
          <option value="">All statuses</option>
          {['active', 'available', 'under_maintenance', 'damaged', 'out_of_service', 'disposed'].map((s) => (
            <option key={s} value={s}>{s.replace('_', ' ')}</option>
          ))}
        </select>
      </div>

      {assetsRes.error ? <ErrorBox message={assetsRes.error} onRetry={assetsRes.reload} /> : assetsRes.loading ? <Skeleton /> : (
        <div className="card">
          <DataTable
            rows={assetsRes.data.items}
            empty={{ title: 'No assets registered yet' }}
            columns={[
              { label: 'Code / Barcode', render: (r) => <><p className="font-mono text-xs">{r.assetCode}</p><p className="muted font-mono text-[11px]">{r.barcodeValue}</p></> },
              { label: 'Asset', render: (r) => <><p className="font-medium">{r.name}</p><p className="muted">{r.category} {r.brand ? `· ${r.brand}` : ''}</p></> },
              { label: 'Location', render: (r) => r.roomId ? `Room ${r.roomId.roomNumber}` : 'Unassigned' },
              { label: 'Assigned To', render: (r) => r.assignedStaffId?.name ?? '—' },
              { label: 'Status', render: (r) => <Badge value={r.status === 'active' || r.status === 'available' ? 'active' : r.status === 'under_maintenance' ? 'pending' : 'suspended'} /> },
              {
                label: 'Actions',
                render: (r) => (
                  <div className="flex flex-wrap gap-1">
                    <button className="btn btn-ghost text-xs" onClick={() => openQr(r)}>QR / Label</button>
                    {canWrite && <button className="btn btn-ghost text-xs" onClick={() => setModal({ edit: r })}>Edit</button>}
                    {canWrite && <button className="btn btn-ghost text-xs" onClick={() => setModal({ maint: r })}>Service</button>}
                  </div>
                ),
              },
            ]}
          />
          <Pagination data={assetsRes.data} onPage={(page) => setQuery({ ...query, page })} />
        </div>
      )}

      {(modal === 'add' || editing) && (
        <Modal title={editing ? `Edit ${editing.name}` : 'Register asset'} onClose={() => setModal(null)}>
          <form onSubmit={saveAsset} className="grid gap-3 sm:grid-cols-2">
            <Field label="Asset name *" name="name" required defaultValue={editing?.name} placeholder="e.g. Classroom Ceiling Fan" />
            <label className="block"><span className="mb-1 block text-sm font-medium">Group</span>
              <select className="input" name="group" defaultValue={editing?.group ?? 'furniture'}>
                <option value="furniture">Furniture</option>
                <option value="electrical_appliance">Electrical Appliance</option>
                <option value="other">Other Equipment</option>
              </select>
            </label>
            <Field label="Category *" name="category" required defaultValue={editing?.category} placeholder="e.g. Fan, Desk, Projector" />
            <Field label="Brand" name="brand" defaultValue={editing?.brand} />
            <Field label="Model number" name="modelNumber" defaultValue={editing?.modelNumber} />
            <Field label="Serial number" name="serialNumber" defaultValue={editing?.serialNumber} />
            <Field label="Purchase price" name="purchasePrice" type="number" defaultValue={editing?.purchasePrice ?? 0} />
            <Field label="Supplier" name="supplierName" defaultValue={editing?.supplierName} />
            <label className="block"><span className="mb-1 block text-sm font-medium">Room</span>
              <select className="input" name="roomId" defaultValue={editing?.roomId?._id ?? ''}>
                <option value="">Unassigned</option>
                {rooms.map((rm) => <option key={rm._id} value={rm._id}>Room {rm.roomNumber} ({rm.roomType.replace('_', ' ')})</option>)}
              </select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Assigned employee</span>
              <select className="input" name="assignedStaffId" defaultValue={editing?.assignedStaffId?._id ?? ''}>
                <option value="">None</option>
                {staffList.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Condition</span>
              <select className="input" name="condition" defaultValue={editing?.condition ?? 'good'}>
                {['new', 'good', 'fair', 'damaged', 'beyond_repair'].map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}
              </select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Status</span>
              <select className="input" name="status" defaultValue={editing?.status ?? 'available'}>
                {['active', 'available', 'under_maintenance', 'damaged', 'out_of_service', 'disposed'].map((s) => (
                  <option key={s} value={s}>{s.replace('_', ' ')}</option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy}>Save asset</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === 'qr' && qrData && (
        <Modal title={`Asset Label — ${qrData.assetCode}`} onClose={() => setModal(null)}>
          <div className="flex flex-col items-center rounded-xl border p-5 text-center dark:border-slate-700">
            <img src={qrData.qrDataUrl} alt={`QR code for ${qrData.assetCode}`} className="h-44 w-44 rounded-lg bg-white p-2" />
            <p className="mt-3 font-bold">{qrData.asset.name}</p>
            <p className="font-mono text-xs text-indigo-600">{qrData.barcodeValue}</p>
          </div>
          <button className="btn btn-primary mt-4 w-full" onClick={() => window.print()}>Print Asset Tag</button>
        </Modal>
      )}

      {modal?.maint && (
        <Modal title={`Log Service — ${modal.maint.name}`} onClose={() => setModal(null)}>
          <form onSubmit={logMaintenance} className="space-y-3">
            <Field label="Service description *" name="description" required />
            <Field label="Cost" name="cost" type="number" defaultValue={0} />
            <label className="block"><span className="mb-1 block text-sm font-medium">Update status</span>
              <select className="input" name="status" defaultValue={modal.maint.status}>
                {['active', 'available', 'under_maintenance', 'damaged', 'out_of_service'].map((s) => (
                  <option key={s} value={s}>{s.replace('_', ' ')}</option>
                ))}
              </select>
            </label>
            <button className="btn btn-primary w-full" disabled={busy}>Save maintenance log</button>
          </form>
        </Modal>
      )}
    </>
  );
}

import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, Field, Modal, PageHeader, Skeleton, useFetch, useToast } from '../ui.jsx';

const AREAS = [
  'cleanliness', 'garden', 'playground', 'drinking_water', 'washroom_hygiene',
  'waste_management', 'fire_safety', 'cctv_security', 'emergency_exits', 'first_aid',
];

export function SafetyPage() {
  const toast = useToast();
  const canWrite = useSelector((s) => s.auth.user.permissions.includes('school:safety:write'));
  const [modal, setModal] = useState(false);
  const [busy, setBusy] = useState(false);

  const res = useFetch('/school/safety');
  const buildingsRes = useFetch('/school/infrastructure/buildings');
  const buildings = buildingsRes.data?.items ?? [];

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      await api.post('/school/safety', {
        area: f.get('area'),
        buildingId: f.get('buildingId') || null,
        score: Number(f.get('score') || 100),
        status: f.get('status'),
        findings: f.get('findings') || undefined,
        actionRequired: f.get('actionRequired') || undefined,
      });
      toast('Inspection report submitted');
      setModal(false);
      res.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Environment & Safety" subtitle="Hygiene, fire safety, CCTV, drinking water & inspection reports">
        {canWrite && <button className="btn btn-primary" onClick={() => setModal(true)}>+ Submit inspection</button>}
      </PageHeader>

      <div className="card">
        {res.loading ? <Skeleton /> : (
          <DataTable rows={res.data?.items ?? []} empty={{ title: 'No safety inspections recorded yet' }} columns={[
            { label: 'Code', render: (r) => <span className="font-mono text-xs">{r.inspectionCode}</span> },
            { label: 'Area', render: (r) => <span className="capitalize font-medium">{r.area.replace('_', ' ')}</span> },
            { label: 'Building', render: (r) => r.buildingId?.name ?? 'Campus-wide' },
            { label: 'Score', render: (r) => `${r.score}%` },
            { label: 'Status', render: (r) => <Badge value={r.status === 'compliant' ? 'active' : r.status === 'critical' ? 'suspended' : 'pending'} /> },
            { label: 'Inspector', render: (r) => r.inspectorId?.name ?? '—' },
            { label: 'Date', render: (r) => r.inspectionDate?.slice(0, 10) },
          ]} />
        )}
      </div>

      {modal && (
        <Modal title="Submit safety inspection" onClose={() => setModal(false)}>
          <form onSubmit={submit} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Area</span>
              <select className="input" name="area">{AREAS.map((a) => <option key={a} value={a}>{a.replace('_', ' ')}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Building</span>
              <select className="input" name="buildingId"><option value="">Campus-wide</option>{buildings.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}</select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Score (0-100)" name="score" type="number" min={0} max={100} defaultValue={95} />
              <label className="block"><span className="mb-1 block text-sm font-medium">Status</span>
                <select className="input" name="status"><option value="compliant">Compliant</option><option value="needs_attention">Needs attention</option><option value="critical">Critical</option></select>
              </label>
            </div>
            <Field label="Findings" name="findings" />
            <Field label="Action required" name="actionRequired" />
            <button className="btn btn-primary w-full" disabled={busy}>Submit report</button>
          </form>
        </Modal>
      )}
    </>
  );
}

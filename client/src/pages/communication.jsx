import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, Field, Modal, PageHeader, Skeleton, useFetch, useToast } from '../ui.jsx';

export function CommunicationPage() {
  const toast = useToast();
  const perms = useSelector((s) => s.auth.user.permissions);
  const canWrite = perms.includes('school:notifications:write');
  const canReviewLeaves = perms.includes('school:students:write');
  const [tab, setTab] = useState('announcements');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const annRes = useFetch('/school/communication/announcements');
  const notifRes = useFetch('/school/communication/notifications');
  const leavesRes = useFetch('/school/communication/student-leaves');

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

  const reviewLeave = async (id, status) => {
    try {
      await api.patch(`/school/communication/student-leaves/${id}`, { status });
      toast(`Leave ${status}`);
      leavesRes.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  return (
    <>
      <PageHeader title="Communication" subtitle="School announcements, notifications & student leave applications">
        {canWrite && tab === 'announcements' && <button className="btn btn-primary" onClick={() => setModal('ann')}>+ Publish announcement</button>}
        {canWrite && tab === 'notifications' && <button className="btn btn-primary" onClick={() => setModal('notif')}>+ Send notification</button>}
      </PageHeader>

      <div className="mb-4 flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        <button className={`btn ${tab === 'announcements' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab('announcements')}>Announcements</button>
        <button className={`btn ${tab === 'notifications' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab('notifications')}>Notifications</button>
        {canReviewLeaves && <button className={`btn ${tab === 'leaves' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab('leaves')}>Student Leaves</button>}
      </div>

      {tab === 'announcements' && (
        <div className="card">
          {annRes.loading ? <Skeleton /> : (
            <DataTable rows={annRes.data?.items ?? []} empty={{ title: 'No announcements yet' }} columns={[
              { label: 'Title', render: (r) => <><p className="font-medium">{r.title}</p><p className="muted">{r.message}</p></> },
              { label: 'Audience', render: (r) => <span className="capitalize">{r.audience}</span> },
              { label: 'Priority', render: (r) => <Badge value={r.priority === 'emergency' ? 'suspended' : r.priority === 'important' ? 'pending' : 'active'} /> },
              { label: 'Date', render: (r) => r.createdAt?.slice(0, 10) },
            ]} />
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="card">
          <DataTable rows={notifRes.data?.items ?? []} empty={{ title: 'No notifications' }} columns={[
            { label: 'Title', render: (r) => <><p className="font-medium">{r.title}</p><p className="muted">{r.message}</p></> },
            { label: 'Channel', render: (r) => <span className="uppercase text-xs font-mono">{r.channel}</span> },
            { label: 'Type', render: (r) => <span className="capitalize">{r.type.replace('_', ' ')}</span> },
            { label: 'Status', render: (r) => <Badge value={r.status === 'sent' ? 'active' : 'pending'} /> },
          ]} />
        </div>
      )}

      {tab === 'leaves' && canReviewLeaves && (
        <div className="card">
          <DataTable rows={leavesRes.data?.items ?? []} empty={{ title: 'No student leave requests' }} columns={[
            { label: 'Student', render: (r) => r.studentId?.fullName ?? '—' },
            { label: 'Dates', render: (r) => `${r.startDate?.slice(0, 10)} → ${r.endDate?.slice(0, 10)}` },
            { label: 'Reason', render: (r) => r.reason },
            { label: 'Status', render: (r) => <Badge value={r.status === 'approved' ? 'active' : r.status} /> },
            {
              label: 'Actions',
              render: (r) => r.status === 'pending' ? (
                <div className="flex gap-1">
                  <button className="btn btn-ghost text-xs text-emerald-600" onClick={() => reviewLeave(r._id, 'approved')}>Approve</button>
                  <button className="btn btn-ghost text-xs text-rose-600" onClick={() => reviewLeave(r._id, 'rejected')}>Reject</button>
                </div>
              ) : '—',
            },
          ]} />
        </div>
      )}

      {modal === 'ann' && (
        <Modal title="Publish announcement" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submit('/school/communication/announcements', {
              title: f.get('title'), message: f.get('message'), audience: f.get('audience'), priority: f.get('priority'),
            }, annRes.reload, 'Announcement published');
          }} className="space-y-3">
            <Field label="Title *" name="title" required />
            <Field label="Message *" name="message" required />
            <div className="grid grid-cols-2 gap-2">
              <label className="block"><span className="mb-1 block text-sm font-medium">Audience</span>
                <select className="input" name="audience"><option value="all">All</option><option value="parents">Parents</option><option value="students">Students</option><option value="teachers">Teachers</option><option value="staff">Staff</option></select>
              </label>
              <label className="block"><span className="mb-1 block text-sm font-medium">Priority</span>
                <select className="input" name="priority"><option value="normal">Normal</option><option value="important">Important</option><option value="emergency">Emergency</option></select>
              </label>
            </div>
            <button className="btn btn-primary w-full" disabled={busy}>Publish</button>
          </form>
        </Modal>
      )}

      {modal === 'notif' && (
        <Modal title="Send notification" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submit('/school/communication/notifications', {
              title: f.get('title'), message: f.get('message'), channel: f.get('channel'), type: f.get('type'),
            }, notifRes.reload, 'Notification dispatched');
          }} className="space-y-3">
            <Field label="Title *" name="title" required />
            <Field label="Message *" name="message" required />
            <div className="grid grid-cols-2 gap-2">
              <label className="block"><span className="mb-1 block text-sm font-medium">Channel</span>
                <select className="input" name="channel"><option value="in_app">In-App</option><option value="email">Email</option><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option></select>
              </label>
              <label className="block"><span className="mb-1 block text-sm font-medium">Type</span>
                <select className="input" name="type"><option value="general">General</option><option value="fee_reminder">Fee reminder</option><option value="attendance_alert">Attendance alert</option><option value="exam">Exam</option><option value="emergency">Emergency</option></select>
              </label>
            </div>
            <button className="btn btn-primary w-full" disabled={busy}>Send</button>
          </form>
        </Modal>
      )}
    </>
  );
}

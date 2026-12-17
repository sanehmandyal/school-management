import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, ErrorBox, Field, Modal, PageHeader, Pagination, Skeleton, Stat, useFetch, useToast } from '../ui.jsx';

export function FinancePage() {
  const toast = useToast();
  const perms = useSelector((s) => s.auth.user.permissions);
  const canFeeWrite = perms.includes('school:fees:write');
  const canFinWrite = perms.includes('school:finance:write');
  const canFinRead = perms.includes('school:finance:read');
  const [tab, setTab] = useState('fees');
  const [feeQuery, setFeeQuery] = useState({ page: 1, status: '', feeType: '' });
  const [txQuery, setTxQuery] = useState({ page: 1, type: '' });
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const feesRes = useFetch('/school/finance/fees', Object.fromEntries(Object.entries(feeQuery).filter(([, v]) => v !== '')));
  const txRes = useFetch('/school/finance/transactions', Object.fromEntries(Object.entries(txQuery).filter(([, v]) => v !== '')));
  const studentsRes = useFetch('/school/students', { limit: 100 });
  const students = studentsRes.data?.items ?? [];

  const createFee = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      await api.post('/school/finance/fees', {
        studentId: f.get('studentId'),
        feeType: f.get('feeType'),
        title: f.get('title'),
        month: f.get('month') || undefined,
        amount: Number(f.get('amount')),
        concession: Number(f.get('concession') || 0),
        lateFee: Number(f.get('lateFee') || 0),
        dueDate: f.get('dueDate'),
      });
      toast('Fee created');
      setModal(null);
      feesRes.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const recordPayment = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      const { data } = await api.post(`/school/finance/fees/${modal.pay._id}/pay`, {
        amount: Number(f.get('amount')),
        paymentMethod: f.get('paymentMethod'),
        reference: f.get('reference') || undefined,
      });
      toast(`Payment recorded (${data.transaction.receiptNumber})`);
      setModal({ receipt: { fee: data.fee, tx: data.transaction } });
      feesRes.reload();
      txRes.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const createTransaction = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    setBusy(true);
    try {
      await api.post('/school/finance/transactions', {
        type: f.get('type'),
        category: f.get('category'),
        amount: Number(f.get('amount')),
        paymentMethod: f.get('paymentMethod'),
        description: f.get('description') || undefined,
        reference: f.get('reference') || undefined,
      });
      toast('Transaction recorded');
      setModal(null);
      txRes.reload();
    } catch (err) {
      toast(errorText(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const netDue = (r) => Math.max(0, r.amount - (r.concession || 0) + (r.lateFee || 0));
  const summary = txRes.data?.summary ?? { income: 0, expense: 0, refund: 0, netBalance: 0 };

  return (
    <>
      <PageHeader title="Fees & Finance" subtitle="Student fee schedules, payments, receipts, income & expenses">
        {canFeeWrite && tab === 'fees' && <button className="btn btn-primary" onClick={() => setModal('fee')}>+ Create fee</button>}
        {canFinWrite && tab === 'ledger' && <button className="btn btn-primary" onClick={() => setModal('tx')}>+ Record income / expense</button>}
      </PageHeader>

      {canFinRead && (
        <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Total Income" value={summary.income.toLocaleString()} />
          <Stat label="Total Expenses" value={summary.expense.toLocaleString()} />
          <Stat label="Refunds" value={summary.refund.toLocaleString()} />
          <Stat label="Net Balance" value={summary.netBalance.toLocaleString()} />
        </div>
      )}

      <div className="mb-4 flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        <button className={`btn ${tab === 'fees' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab('fees')}>Student Fees</button>
        {canFinRead && <button className={`btn ${tab === 'ledger' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab('ledger')}>Income & Expenses</button>}
      </div>

      {tab === 'fees' && (
        <>
          <div className="card mb-4 flex flex-wrap gap-3">
            <select className="input w-44" value={feeQuery.feeType} onChange={(e) => setFeeQuery({ ...feeQuery, page: 1, feeType: e.target.value })}>
              <option value="">All fee types</option>
              {['admission', 'tuition', 'transport', 'examination', 'activity', 'other'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <select className="input w-44" value={feeQuery.status} onChange={(e) => setFeeQuery({ ...feeQuery, page: 1, status: e.target.value })}>
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="partial">Partial</option>
              <option value="paid">Paid</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>
          {feesRes.error ? <ErrorBox message={feesRes.error} onRetry={feesRes.reload} /> : feesRes.loading ? <Skeleton /> : (
            <div className="card">
              <DataTable
                rows={feesRes.data.items}
                empty={{ title: 'No fee records yet' }}
                columns={[
                  { label: 'Code', render: (r) => <span className="font-mono text-xs">{r.feeCode}</span> },
                  { label: 'Student', render: (r) => <><p className="font-medium">{r.studentId?.fullName ?? '—'}</p><p className="muted">{r.studentId?.studentCode ?? ''}</p></> },
                  { label: 'Fee', render: (r) => <><p>{r.title}</p><p className="muted capitalize">{r.feeType}</p></> },
                  { label: 'Net / Paid', render: (r) => `${netDue(r).toLocaleString()} / ${r.paidAmount.toLocaleString()}` },
                  { label: 'Due Date', render: (r) => r.dueDate?.slice(0, 10) },
                  { label: 'Status', render: (r) => <Badge value={r.status === 'paid' ? 'active' : r.status === 'refunded' ? 'suspended' : 'pending'} /> },
                  ...(canFeeWrite ? [{
                    label: 'Actions',
                    render: (r) => r.status !== 'paid' && r.status !== 'refunded' ? (
                      <button className="btn btn-ghost text-xs text-indigo-600" onClick={() => setModal({ pay: r })}>Collect</button>
                    ) : '—',
                  }] : []),
                ]}
              />
              <Pagination data={feesRes.data} onPage={(page) => setFeeQuery({ ...feeQuery, page })} />
            </div>
          )}
        </>
      )}

      {tab === 'ledger' && canFinRead && (
        <>
          <div className="card mb-4 flex flex-wrap gap-3">
            <select className="input w-44" value={txQuery.type} onChange={(e) => setTxQuery({ ...txQuery, page: 1, type: e.target.value })}>
              <option value="">All types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
              <option value="refund">Refund</option>
            </select>
          </div>
          {txRes.error ? <ErrorBox message={txRes.error} onRetry={txRes.reload} /> : txRes.loading ? <Skeleton /> : (
            <div className="card">
              <DataTable
                rows={txRes.data.items}
                empty={{ title: 'No transactions yet' }}
                columns={[
                  { label: 'Receipt', render: (r) => <span className="font-mono text-xs">{r.receiptNumber}</span> },
                  { label: 'Type', render: (r) => <Badge value={r.type === 'income' ? 'active' : 'suspended'} /> },
                  { label: 'Category', render: (r) => <span className="capitalize">{r.category.replace('_', ' ')}</span> },
                  { label: 'Amount', render: (r) => <span className="font-semibold">{r.amount.toLocaleString()}</span> },
                  { label: 'Description', render: (r) => r.description || '—' },
                  { label: 'Date', render: (r) => r.transactionDate?.slice(0, 10) },
                ]}
              />
              <Pagination data={txRes.data} onPage={(page) => setTxQuery({ ...txQuery, page })} />
            </div>
          )}
        </>
      )}

      {modal === 'fee' && (
        <Modal title="Create student fee" onClose={() => setModal(null)}>
          <form onSubmit={createFee} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Student *</span>
              <select className="input" name="studentId" required>
                <option value="">Select student…</option>
                {students.map((s) => <option key={s._id} value={s._id}>{s.fullName} ({s.studentCode})</option>)}
              </select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Fee type</span>
              <select className="input" name="feeType">
                {['tuition', 'admission', 'transport', 'examination', 'activity', 'other'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <Field label="Title *" name="title" required placeholder="e.g. April Tuition Fee" />
            <div className="grid grid-cols-3 gap-2">
              <Field label="Amount *" name="amount" type="number" required />
              <Field label="Concession" name="concession" type="number" defaultValue={0} />
              <Field label="Late fee" name="lateFee" type="number" defaultValue={0} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Month (YYYY-MM)" name="month" defaultValue={new Date().toISOString().slice(0, 7)} />
              <Field label="Due date *" name="dueDate" type="date" required />
            </div>
            <button className="btn btn-primary w-full" disabled={busy}>Create fee</button>
          </form>
        </Modal>
      )}

      {modal?.pay && (
        <Modal title={`Collect payment — ${modal.pay.feeCode}`} onClose={() => setModal(null)}>
          <form onSubmit={recordPayment} className="space-y-3">
            <p className="muted">Remaining balance: {Math.max(0, netDue(modal.pay) - modal.pay.paidAmount).toLocaleString()}</p>
            <Field label="Amount *" name="amount" type="number" step="any" required defaultValue={Math.max(0, netDue(modal.pay) - modal.pay.paidAmount)} />
            <label className="block"><span className="mb-1 block text-sm font-medium">Payment method</span>
              <select className="input" name="paymentMethod">
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank transfer</option>
                <option value="online">Online</option>
              </select>
            </label>
            <Field label="Reference / Transaction ID" name="reference" />
            <button className="btn btn-primary w-full" disabled={busy}>Record payment</button>
          </form>
        </Modal>
      )}

      {modal?.receipt && (
        <Modal title="Payment Receipt" onClose={() => setModal(null)}>
          <div className="rounded-xl border p-4 text-sm dark:border-slate-700">
            <p className="font-mono text-xs text-indigo-600">{modal.receipt.tx.receiptNumber}</p>
            <p className="mt-1 text-lg font-bold">Amount Paid: {modal.receipt.tx.amount.toLocaleString()}</p>
            <p className="muted">{modal.receipt.tx.description}</p>
            <p className="mt-2">Method: <span className="capitalize">{modal.receipt.tx.paymentMethod.replace('_', ' ')}</span></p>
            <p>Fee Status: <span className="capitalize font-medium">{modal.receipt.fee.status}</span></p>
          </div>
          <button className="btn btn-primary mt-4 w-full" onClick={() => window.print()}>Print Receipt</button>
        </Modal>
      )}

      {modal === 'tx' && (
        <Modal title="Record income or expense" onClose={() => setModal(null)}>
          <form onSubmit={createTransaction} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <label className="block"><span className="mb-1 block text-sm font-medium">Type</span>
                <select className="input" name="type"><option value="expense">Expense</option><option value="income">Income</option></select>
              </label>
              <label className="block"><span className="mb-1 block text-sm font-medium">Category</span>
                <select className="input" name="category">
                  {['utility', 'maintenance', 'purchase', 'salary', 'other'].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </div>
            <Field label="Amount *" name="amount" type="number" step="any" required />
            <label className="block"><span className="mb-1 block text-sm font-medium">Method</span>
              <select className="input" name="paymentMethod">
                <option value="bank_transfer">Bank transfer</option><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option>
              </select>
            </label>
            <Field label="Description" name="description" />
            <Field label="Reference / Invoice #" name="reference" />
            <button className="btn btn-primary w-full" disabled={busy}>Save transaction</button>
          </form>
        </Modal>
      )}
    </>
  );
}

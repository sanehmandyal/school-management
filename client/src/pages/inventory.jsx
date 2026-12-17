import { useState } from 'react';
import { useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { Badge, DataTable, Field, Modal, PageHeader, Skeleton, useFetch, useToast } from '../ui.jsx';

export function InventoryPage() {
  const toast = useToast();
  const canWrite = useSelector((s) => s.auth.user.permissions.includes('school:inventory:write'));
  const [tab, setTab] = useState('items');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const itemsRes = useFetch('/school/inventory/items');
  const suppliersRes = useFetch('/school/inventory/suppliers');
  const purchasesRes = useFetch('/school/inventory/purchases');

  const items = itemsRes.data?.items ?? [];
  const suppliers = suppliersRes.data?.items ?? [];
  const purchases = purchasesRes.data?.items ?? [];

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
      <PageHeader title="Inventory & Purchases" subtitle="Stock items, low-stock alerts, suppliers & purchase orders">
        {canWrite && tab === 'items' && <button className="btn btn-primary" onClick={() => setModal('item')}>+ Add item</button>}
        {canWrite && tab === 'suppliers' && <button className="btn btn-primary" onClick={() => setModal('supplier')}>+ Add supplier</button>}
        {canWrite && tab === 'purchases' && <button className="btn btn-primary" onClick={() => setModal('purchase')}>+ Record purchase</button>}
      </PageHeader>

      <div className="mb-4 flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {[['items', 'Stock Items'], ['suppliers', 'Suppliers'], ['purchases', 'Purchase Orders']].map(([k, label]) => (
          <button key={k} className={`btn ${tab === k ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      {tab === 'items' && (
        <div className="card">
          {itemsRes.loading ? <Skeleton /> : (
            <DataTable rows={items} empty={{ title: 'No inventory items yet' }} columns={[
              { label: 'Code', render: (r) => <span className="font-mono text-xs">{r.itemCode}</span> },
              { label: 'Item', render: (r) => <><p className="font-medium">{r.name}</p><p className="muted capitalize">{r.category}</p></> },
              { label: 'Stock', render: (r) => `${r.quantity} ${r.unit}` },
              { label: 'Alert', render: (r) => <Badge value={r.quantity <= r.reorderLevel ? 'suspended' : 'active'} /> },
              ...(canWrite ? [{ label: 'Actions', render: (r) => <button className="btn btn-ghost text-xs" onClick={() => setModal({ move: r })}>Stock Move</button> }] : []),
            ]} />
          )}
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="card">
          <DataTable rows={suppliers} empty={{ title: 'No suppliers yet' }} columns={[
            { label: 'Name', render: (r) => r.name },
            { label: 'Contact', render: (r) => r.contactPerson || '—' },
            { label: 'Phone', render: (r) => r.phone || '—' },
            { label: 'Category', render: (r) => r.category || '—' },
          ]} />
        </div>
      )}

      {tab === 'purchases' && (
        <div className="card">
          <DataTable rows={purchases} empty={{ title: 'No purchase orders yet' }} columns={[
            { label: 'PO #', render: (r) => <span className="font-mono text-xs">{r.purchaseCode}</span> },
            { label: 'Supplier', render: (r) => r.supplierId?.name ?? '—' },
            { label: 'Total', render: (r) => r.totalAmount.toLocaleString() },
            { label: 'Invoice', render: (r) => r.invoiceNumber || '—' },
            { label: 'Status', render: (r) => <Badge value={r.status === 'received' ? 'active' : 'pending'} /> },
          ]} />
        </div>
      )}

      {modal === 'item' && (
        <Modal title="Add inventory item" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submit('/school/inventory/items', {
              name: f.get('name'), category: f.get('category'), unit: f.get('unit'),
              quantity: Number(f.get('quantity') || 0), reorderLevel: Number(f.get('reorderLevel') || 10),
              supplierId: f.get('supplierId') || null,
            }, itemsRes.reload, 'Item added');
          }} className="space-y-3">
            <Field label="Item name *" name="name" required />
            <div className="grid grid-cols-2 gap-2">
              <label className="block"><span className="mb-1 block text-sm font-medium">Category</span>
                <select className="input" name="category">
                  {['stationery', 'cleaning', 'laboratory', 'sports', 'electrical', 'maintenance', 'office', 'other'].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <Field label="Unit" name="unit" defaultValue="pcs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Opening stock" name="quantity" type="number" defaultValue={0} />
              <Field label="Reorder level" name="reorderLevel" type="number" defaultValue={10} />
            </div>
            <label className="block"><span className="mb-1 block text-sm font-medium">Supplier</span>
              <select className="input" name="supplierId"><option value="">None</option>{suppliers.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
            </label>
            <button className="btn btn-primary w-full" disabled={busy}>Add item</button>
          </form>
        </Modal>
      )}

      {modal?.move && (
        <Modal title={`Stock movement — ${modal.move.name}`} onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submit(`/school/inventory/items/${modal.move._id}/move`, {
              type: f.get('type'), quantity: Number(f.get('quantity')), notes: f.get('notes'),
            }, itemsRes.reload, 'Stock updated');
          }} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Movement</span>
              <select className="input" name="type"><option value="entry">Stock Entry (+)</option><option value="issue">Stock Issue (-)</option><option value="return">Stock Return (+)</option></select>
            </label>
            <Field label="Quantity *" name="quantity" type="number" min={1} required defaultValue={1} />
            <Field label="Notes" name="notes" />
            <button className="btn btn-primary w-full" disabled={busy}>Record movement</button>
          </form>
        </Modal>
      )}

      {modal === 'supplier' && (
        <Modal title="Add supplier" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            submit('/school/inventory/suppliers', {
              name: f.get('name'), contactPerson: f.get('contactPerson'), phone: f.get('phone'), category: f.get('category'),
            }, suppliersRes.reload, 'Supplier added');
          }} className="space-y-3">
            <Field label="Supplier name *" name="name" required />
            <Field label="Contact person" name="contactPerson" />
            <Field label="Phone" name="phone" type="tel" />
            <Field label="Category" name="category" />
            <button className="btn btn-primary w-full" disabled={busy}>Save supplier</button>
          </form>
        </Modal>
      )}

      {modal === 'purchase' && (
        <Modal title="Record purchase order" onClose={() => setModal(null)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            const itemId = f.get('itemId');
            const selectedItem = items.find((i) => i._id === itemId);
            submit('/school/inventory/purchases', {
              supplierId: f.get('supplierId'),
              invoiceNumber: f.get('invoiceNumber'),
              items: [{ itemId: itemId || null, name: selectedItem?.name || f.get('itemName'), quantity: Number(f.get('quantity')), unitPrice: Number(f.get('unitPrice')) }],
              status: 'received',
            }, () => { purchasesRes.reload(); itemsRes.reload(); }, 'Purchase recorded');
          }} className="space-y-3">
            <label className="block"><span className="mb-1 block text-sm font-medium">Supplier *</span>
              <select className="input" name="supplierId" required>{suppliers.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
            </label>
            <label className="block"><span className="mb-1 block text-sm font-medium">Inventory item</span>
              <select className="input" name="itemId"><option value="">Custom item</option>{items.map((i) => <option key={i._id} value={i._id}>{i.name}</option>)}</select>
            </label>
            <Field label="Item name (if custom)" name="itemName" />
            <div className="grid grid-cols-2 gap-2">
              <Field label="Quantity *" name="quantity" type="number" min={1} required defaultValue={10} />
              <Field label="Unit price *" name="unitPrice" type="number" min={0} required defaultValue={100} />
            </div>
            <Field label="Invoice #" name="invoiceNumber" />
            <button className="btn btn-primary w-full" disabled={busy}>Record purchase</button>
          </form>
        </Modal>
      )}
    </>
  );
}

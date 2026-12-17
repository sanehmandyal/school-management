import { useState } from 'react';
import { api, errorText } from '../api.js';
import { Empty, PageHeader, Skeleton, useFetch, useToast } from '../ui.jsx';

const REPORT_TYPES = [
  ['students', 'Students'],
  ['staff', 'Staff'],
  ['attendance', 'Attendance'],
  ['fees', 'Fees & Pending'],
  ['assets', 'Assets'],
  ['maintenance', 'Maintenance'],
  ['inventory', 'Inventory'],
  ['transport', 'Transport'],
  ['infrastructure', 'Infrastructure'],
];

export function ReportsPage() {
  const toast = useToast();
  const [type, setType] = useState('students');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const params = { type, format: 'json', ...(from ? { from } : {}), ...(to ? { to } : {}) };
  const { data, loading } = useFetch('/school/reports', params);

  const download = async (format) => {
    try {
      const res = await api.get('/school/reports', {
        params: { type, format, ...(from ? { from } : {}), ...(to ? { to } : {}) },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${type}-report.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast(errorText(err), 'error');
    }
  };

  return (
    <>
      <PageHeader title="Reports & Analytics" subtitle="Dynamic reports with PDF and Excel (.xlsx) export">
        <button className="btn btn-ghost" onClick={() => download('pdf')}>Export PDF</button>
        <button className="btn btn-primary" onClick={() => download('xlsx')}>Export Excel</button>
      </PageHeader>

      <div className="card mb-4 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Report module</span>
          <select className="input w-48" value={type} onChange={(e) => setType(e.target.value)}>
            {REPORT_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">From</span>
          <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">To</span>
          <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>

      <div className="card overflow-x-auto">
        {loading ? <Skeleton /> : !data?.rows?.length ? <Empty title="No records match this report" /> : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                {data.columns.map((c) => <th key={c} className="px-3 py-2 font-medium text-slate-500">{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row, i) => (
                <tr key={i} className="border-b border-slate-100 dark:border-slate-800">
                  {row.map((cell, j) => <td key={j} className="px-3 py-2">{String(cell ?? '—')}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

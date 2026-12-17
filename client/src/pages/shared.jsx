import { useState } from 'react';
import { DataTable, Empty, ErrorBox, PageHeader, Pagination, Skeleton, dateTime, useFetch } from '../ui.jsx';

export function ActivityList({ items }) {
  if (!items.length) return <Empty title="No activity yet" />;
  return (
    <ul className="space-y-3 text-sm">
      {items.map((a) => (
        <li key={a._id} className="flex flex-wrap justify-between gap-x-3">
          <span><strong>{a.actorName || 'Public visitor'}</strong> · {a.action}</span>
          <span className="muted">{dateTime(a.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}

export function AuditTable({ url }) {
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useFetch(url, { page, limit: 20 });
  return (
    <>
      <PageHeader title="Audit log" />
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Skeleton /> : (
        <div className="card">
          <DataTable
            rows={data.items}
            empty={{ title: 'Nothing recorded yet' }}
            columns={[
              { label: 'When', render: (r) => dateTime(r.createdAt) },
              { label: 'Who', render: (r) => r.actorName || 'Public visitor' },
              { label: 'Action', render: (r) => <code>{r.action}</code> },
            ]}
          />
          <Pagination data={data} onPage={setPage} />
        </div>
      )}
    </>
  );
}

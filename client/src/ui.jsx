import { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { api, errorText } from './api.js';
import { toastAdded, toastRemoved } from './store.js';

export const useToast = () => {
  const dispatch = useDispatch();
  return useCallback((message, type) => dispatch(toastAdded(message, type)), [dispatch]);
};

export function useFetch(url, params) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [version, setVersion] = useState(0);
  const key = JSON.stringify(params ?? {});
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    api.get(url, { params: JSON.parse(key) })
      .then(({ data }) => live && setState({ data, error: null, loading: false }))
      .catch((e) => live && setState({ data: null, error: errorText(e), loading: false }));
    return () => { live = false; };
  }, [url, key, version]);
  return { ...state, reload: useCallback(() => setVersion((v) => v + 1), []) };
}

function Toast({ toast }) {
  const dispatch = useDispatch();
  useEffect(() => {
    const timer = setTimeout(() => dispatch(toastRemoved(toast.id)), 5000);
    return () => clearTimeout(timer);
  }, [dispatch, toast.id]);
  const tone = toast.type === 'error' ? 'bg-rose-600' : 'bg-emerald-600';
  return <div className={`${tone} rounded-lg px-4 py-3 text-sm text-white shadow-lg`}>{toast.message}</div>;
}

export function Toasts() {
  const toasts = useSelector((s) => s.ui.toasts);
  return (
    <div role="status" aria-live="polite" className="fixed inset-x-4 bottom-4 z-50 space-y-2 sm:left-auto sm:w-80">
      {toasts.map((t) => <Toast key={t.id} toast={t} />)}
    </div>
  );
}

export function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="animate-fade-up m-auto max-h-[92dvh] w-[min(36rem,calc(100vw-1rem))] overscroll-contain rounded-2xl border border-slate-200/80 bg-white p-4 text-slate-900 shadow-2xl backdrop:bg-slate-950/60 backdrop:backdrop-blur-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
      <div className="mb-4 flex items-center justify-between gap-4 border-b border-slate-100 pb-3 dark:border-slate-800">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <button type="button" className="btn btn-ghost min-h-8 px-2.5 py-1" onClick={onClose} aria-label="Close">✕</button>
      </div>
      {children}
    </dialog>
  );
}

function sanitizeTel(e) {
  const raw = e.target.value;
  const leadPlus = raw.startsWith('+') ? '+' : '';
  const body = raw.slice(leadPlus ? 1 : 0).replace(/[^\d\s-]/g, '');
  // Cap total digits at 15
  let digits = 0;
  let out = leadPlus;
  for (const ch of body) {
    if (/\d/.test(ch)) {
      if (digits >= 15) continue;
      digits += 1;
    }
    out += ch;
  }
  if (out !== raw) e.target.value = out;
}

export const Field = ({ label, className = '', type = 'text', maxLength, onInput, pattern, title, ...props }) => {
  const [showPassword, setShowPassword] = useState(false);
  const isTel = type === 'tel';
  const isPassword = type === 'password';
  const resolvedType = isPassword && showPassword ? 'text' : type;
  const resolvedMax = maxLength ?? (isTel ? 18 : type === 'email' ? 120 : 120);
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-sm font-medium">{label}</span>
      <div className="relative">
        <input
          className={`input ${isPassword ? 'pr-16' : ''}`}
          type={resolvedType}
          maxLength={resolvedMax}
          pattern={pattern ?? (isTel ? '^\\+?[1-9][\\d\\s\\-]{8,17}$' : undefined)}
          title={title ?? (isTel ? 'Enter a valid 10–15 digit phone number' : undefined)}
          onInput={(e) => {
            if (isTel) sanitizeTel(e);
            if (onInput) onInput(e);
          }}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-2 my-auto h-7 rounded-lg px-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        )}
      </div>
    </label>
  );
};

export const PageHeader = ({ title, subtitle, children }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {subtitle && <p className="muted">{subtitle}</p>}
    </div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);

export const Skeleton = ({ rows = 4 }) => (
  <div className="space-y-3" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />)}
  </div>
);

export const Empty = ({ title, hint }) => (
  <div className="py-10 text-center">
    <p className="font-medium">{title}</p>
    {hint && <p className="muted">{hint}</p>}
  </div>
);

export const ErrorBox = ({ message, onRetry }) => (
  <div className="card text-center">
    <p className="mb-3 text-rose-600">{message}</p>
    <button className="btn btn-ghost" onClick={onRetry}>Try again</button>
  </div>
);

export const Stat = ({ label, value, note }) => (
  <div className="card-stat">
    <p className="muted text-xs font-medium uppercase tracking-wider">{label}</p>
    <p className="mt-1.5 text-3xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-white">{value}</p>
    {note && <p className="muted mt-1 text-xs">{note}</p>}
  </div>
);

const TONES = {
  active: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30',
  pending: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30',
  suspended: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30',
  rejected: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30',
  deactivated: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/30',
};
export const Badge = ({ value }) => (
  <span className={`rounded-full px-2.5 py-1 text-xs font-medium capitalize ${TONES[value] ?? TONES.deactivated}`}>{value}</span>
);

// Tables become stacked cards below the `sm` breakpoint.
export function DataTable({ columns, rows, empty }) {
  if (!rows.length) return <Empty {...empty} />;
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full text-left text-sm">
      <thead className="hidden sm:table-header-group">
        <tr className="border-b border-slate-200 dark:border-slate-800">
          {columns.map((c) => <th key={c.label} className="px-3 py-2 font-medium text-slate-500">{c.label}</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row._id} className="block border-b border-slate-100 py-3 transition-colors hover:bg-slate-50/80 sm:table-row sm:py-0 dark:border-slate-800/80 dark:hover:bg-slate-800/40">
            {columns.map((c) => (
              <td key={c.label} className="flex justify-between gap-4 px-1 py-1 break-words sm:table-cell sm:px-3 sm:py-3">
                <span className="text-slate-500 sm:hidden">{c.label}</span>
                <span className="min-w-0 text-right sm:text-left">{c.render(row)}</span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

export const Pagination = ({ data, onPage }) => (
  <div className="mt-4 flex items-center justify-between gap-3">
    <span className="muted">{data.total} total · page {data.page} of {data.pages}</span>
    <div className="flex gap-2">
      <button className="btn btn-ghost" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous</button>
      <button className="btn btn-ghost" disabled={data.page >= data.pages} onClick={() => onPage(data.page + 1)}>Next</button>
    </div>
  </div>
);

export function Credentials({ credentials, onClose }) {
  return (
    <Modal title="Temporary password" onClose={onClose}>
      <p className="muted mb-3">This is shown once. Share it through a secure channel; it must be changed at first sign-in.</p>
      <dl className="space-y-2 rounded-lg bg-slate-100 p-4 font-mono text-sm break-all dark:bg-slate-800">
        <div><dt className="muted">Email</dt><dd>{credentials.email}</dd></div>
        <div><dt className="muted">Password</dt><dd>{credentials.temporaryPassword}</dd></div>
      </dl>
      <button className="btn btn-primary mt-4 w-full" onClick={onClose}>I have saved it</button>
    </Modal>
  );
}

export const dateTime = (value) => (value ? new Date(value).toLocaleString() : '—');

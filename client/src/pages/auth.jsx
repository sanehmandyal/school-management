import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { api, errorText } from '../api.js';
import { signedIn } from '../store.js';
import { Field } from '../ui.jsx';

const Shell = ({ title, subtitle, children }) => (
  <main className="relative grid min-h-dvh place-items-center overflow-hidden p-4">
    <div aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-indigo-500/15 blur-3xl dark:bg-indigo-500/10" />
    <div className="card animate-fade-up relative w-full max-w-md shadow-xl shadow-slate-200/60 dark:shadow-none">
      <div className="mb-3 flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-sm font-bold text-white shadow-sm shadow-indigo-500/30">S</span>
        <span className="text-sm font-bold tracking-tight text-indigo-600 dark:text-indigo-400">SchoolOS</span>
      </div>
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <p className="muted mb-5 mt-1">{subtitle}</p>
      {children}
    </div>
  </main>
);

// Shared submit handling: busy state plus an inline error.
function useSubmit(action) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const onSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await action(Object.fromEntries(new FormData(event.target)));
    } catch (e) {
      setError(e.response ? errorText(e) : e.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, onSubmit };
}

const Alert = ({ error }) => error && <p role="alert" className="text-sm text-rose-600">{error}</p>;

export function Login() {
  const dispatch = useDispatch();
  const [searchParams] = useSearchParams();
  const prefillEmail = searchParams.get('email') || '';
  const { busy, error, onSubmit } = useSubmit(async (values) => {
    const { data } = await api.post('/auth/login', values);
    dispatch(signedIn(data));
  });
  return (
    <Shell title="Sign in" subtitle="Use the credentials for your account.">
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Email" name="email" type="email" autoComplete="username" defaultValue={prefillEmail} required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        <Alert error={error} />
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="muted mt-4">New school? <Link className="text-indigo-600" to="/register">Register / Sign up</Link></p>
    </Shell>
  );
}

export function ChangePassword() {
  const dispatch = useDispatch();
  const forced = useSelector((s) => s.auth.user.mustChangePassword);
  const { busy, error, onSubmit } = useSubmit(async ({ currentPassword, newPassword, confirm }) => {
    if (newPassword !== confirm) throw new Error('The new passwords do not match');
    const { data } = await api.post('/auth/change-password', { currentPassword, newPassword });
    dispatch(signedIn(data));
  });
  return (
    <Shell title="Change your password" subtitle={forced ? 'Replace your temporary password to continue.' : 'Choose a new password.'}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" required />
        <Field label="New password (10+ characters, letters and numbers)" name="newPassword" type="password" autoComplete="new-password" minLength={10} required />
        <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" required />
        <Alert error={error} />
        <button className="btn btn-primary w-full" disabled={busy}>Save password</button>
      </form>
    </Shell>
  );
}

const SEQUENTIAL_RUNS = ['0123456789', '1234567890', '9876543210', '0987654321'];
function isValidPhoneClient(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!/^[1-9]\d{9,14}$/.test(digits)) return false;
  if (/^(\d)\1+$/.test(digits)) return false;
  if (/^(\d{2})\1{4,}$/.test(digits)) return false;
  for (const seq of SEQUENTIAL_RUNS) {
    for (let i = 0; i <= seq.length - 8; i++) {
      if (digits.includes(seq.slice(i, i + 8))) return false;
    }
  }
  return true;
}

export function Register() {
  const [done, setDone] = useState(null);
  const { busy, error, onSubmit } = useSubmit(async (v) => {
    if (!isValidPhoneClient(v.schoolPhone)) throw new Error('Enter a valid 10–15 digit school phone number (no repeated or sequential digits)');
    if (!isValidPhoneClient(v.principalPhone)) throw new Error('Enter a valid 10–15 digit principal phone number (no repeated or sequential digits)');
    if (v.principalPassword !== v.confirmPassword) throw new Error('Passwords do not match');
    const { data } = await api.post('/public/registrations', {
      school: { name: v.schoolName, email: v.schoolEmail, phone: v.schoolPhone, address: { line1: v.line1, city: v.city, state: v.state } },
      principal: { name: v.principalName, email: v.principalEmail, phone: v.principalPhone, password: v.principalPassword },
      website_hp: v.website_hp || '',
    });
    setDone({ message: data.message, email: v.principalEmail });
  });
  return (
    <Shell title="Register your school" subtitle="Create your school & principal account. A platform administrator reviews every registration.">
      {done ? (
        <div className="space-y-4">
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
            {done.message}
          </p>
          <p className="muted text-sm">Once approved, sign in using <strong>{done.email}</strong> and the password you just created.</p>
          <Link className="btn btn-primary w-full text-center" to={`/login?email=${encodeURIComponent(done.email)}`}>
            Go to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <input type="text" name="website_hp" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
          <Field label="School name *" name="schoolName" required />
          <Field label="School email" name="schoolEmail" type="email" />
          <Field label="School phone * (10–15 digits)" name="schoolPhone" type="tel" minLength={10} placeholder="+91 98201 44556" required />
          <Field label="Address" name="line1" />
          <div className="grid grid-cols-2 gap-3">
            <Field label="City" name="city" />
            <Field label="State" name="state" />
          </div>
          <Field label="Principal name *" name="principalName" required />
          <Field label="Principal email * (used to sign in)" name="principalEmail" type="email" required />
          <Field label="Principal phone * (10–15 digits)" name="principalPhone" type="tel" minLength={10} placeholder="+91 98201 44557" required />
          <Field label="Password * (10+ characters, letters & numbers)" name="principalPassword" type="password" minLength={10} autoComplete="new-password" required />
          <Field label="Confirm password *" name="confirmPassword" type="password" minLength={10} autoComplete="new-password" required />
          <Alert error={error} />
          <button className="btn btn-primary w-full" disabled={busy}>Register & Create Account</button>
        </form>
      )}
      <p className="muted mt-4">Already registered? <Link className="text-indigo-600" to="/login">Sign in</Link></p>
    </Shell>
  );
}

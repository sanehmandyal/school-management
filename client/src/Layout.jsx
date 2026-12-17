import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { api } from './api.js';
import { signedOut, toggleTheme } from './store.js';

const NAV = [
  { to: '/platform', label: 'Overview', icon: '◧', permission: 'platform:analytics:read' },
  { to: '/platform/schools', label: 'Schools', icon: '▦', permission: 'platform:schools:read' },
  { to: '/platform/audit', label: 'Audit log', icon: '≣', permission: 'platform:audit:read' },
  { to: '/school', label: 'Dashboard', icon: '◧', permission: 'school:dashboard:read' },
  { to: '/school', label: 'Parent Portal', icon: '◧', permission: 'school:portal:parent' },
  { to: '/school', label: 'Student Portal', icon: '◧', permission: 'school:portal:student' },
  { to: '/school/students', label: 'Students', icon: '🎓', permission: 'school:students:read' },
  { to: '/school/staff', label: 'Staff & HR', icon: '👥', permission: 'school:staff:read' },
  { to: '/school/academics', label: 'Academics', icon: '📚', permission: 'school:academics:read' },
  { to: '/school/attendance', label: 'Attendance', icon: '✓', permission: 'school:attendance:read' },
  { to: '/school/finance', label: 'Fees & Finance', icon: '₹', permission: 'school:fees:read' },
  { to: '/school/infrastructure', label: 'Infrastructure', icon: '🏢', permission: 'school:infrastructure:read' },
  { to: '/school/assets', label: 'Assets & QR', icon: '📦', permission: 'school:assets:read' },
  { to: '/school/maintenance', label: 'Maintenance', icon: '🔧', permission: 'school:maintenance:read' },
  { to: '/school/inventory', label: 'Inventory', icon: '📋', permission: 'school:inventory:read' },
  { to: '/school/library', label: 'Library', icon: '📖', permission: 'school:library:read' },
  { to: '/school/transport', label: 'Transport', icon: '🚌', permission: 'school:transport:read' },
  { to: '/school/safety', label: 'Safety', icon: '🛡', permission: 'school:safety:read' },
  { to: '/school/communication', label: 'Communication', icon: '🔔', permission: 'school:notifications:read' },
  { to: '/school/documents', label: 'Documents', icon: '📁', permission: 'school:documents:read' },
  { to: '/school/reports', label: 'Reports', icon: '📊', permission: 'school:reports:read' },
  { to: '/school/profile', label: 'School profile', icon: '⌂', permission: 'school:profile:read' },
  { to: '/school/users', label: 'Users', icon: '☺', permission: 'school:users:read' },
  { to: '/school/audit', label: 'Audit log', icon: '≣', permission: 'school:audit:read' },
];

export function Layout() {
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user);
  const theme = useSelector((s) => s.ui.theme);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const signOut = async () => {
    await api.post('/auth/logout').catch(() => {});
    dispatch(signedOut());
  };

  return (
    <div className="flex min-h-dvh">
      {open && <button aria-label="Close menu" className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 overscroll-contain flex-col border-r border-slate-200/80 bg-white/95 p-3 backdrop-blur-md transition-transform lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0 dark:border-slate-800/80 dark:bg-slate-900/95 ${open ? 'translate-x-0' : '-translate-x-full'} ${collapsed ? 'lg:w-18' : ''}`}>
        <div className="mb-4 flex items-center justify-between gap-2.5 px-2.5 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-sm font-bold text-white shadow-sm shadow-indigo-500/30">S</span>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-white">SchoolOS</p>
                <p className="truncate text-[11px] font-medium text-indigo-600 dark:text-indigo-400">Multi-Tenant ERP</p>
              </div>
            )}
          </div>
          <button className="btn btn-ghost min-h-8 px-2 py-1 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">✕</button>
        </div>
        <nav className="no-scrollbar flex-1 space-y-1 overflow-y-auto pr-1">
          {NAV.filter((n) => user.permissions.includes(n.permission)).map((n) => (
            <NavLink key={n.to} to={n.to} end onClick={() => setOpen(false)} title={n.label}
              className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-150 ${isActive ? 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/25' : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'}`}>
              <span aria-hidden="true">{n.icon}</span>
              <span className={collapsed ? 'lg:sr-only' : ''}>{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <button className="btn btn-ghost mt-2 hidden lg:inline-flex" onClick={() => setCollapsed(!collapsed)} aria-label="Collapse sidebar">
          {collapsed ? '»' : '« Collapse'}
        </button>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-slate-200/80 bg-white/80 px-3 py-2.5 backdrop-blur-md sm:px-4 dark:border-slate-800/80 dark:bg-slate-900/80">
          <button className="btn btn-ghost shrink-0 px-2.5 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">☰</button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user.school?.name ?? 'Platform administration'}</p>
            <p className="muted truncate text-xs">{user.school ? `${user.school.schoolCode} · ` : ''}{user.name} · {user.roleLabel}</p>
          </div>
          <button className="btn btn-ghost shrink-0 px-2.5" onClick={() => dispatch(toggleTheme())} aria-label="Switch theme">{theme === 'dark' ? '☀' : '☾'}</button>
          <button className="btn btn-ghost shrink-0 px-3 text-xs sm:text-sm" onClick={signOut}>Sign out</button>
        </header>
        <main className="animate-fade-up mx-auto max-w-6xl p-3 sm:p-6"><Outlet /></main>
      </div>
    </div>
  );
}

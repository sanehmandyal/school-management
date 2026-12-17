import { lazy, StrictMode, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider, useSelector } from 'react-redux';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { refreshSession } from './api.js';
import { store } from './store.js';
import { Layout } from './Layout.jsx';
import { Skeleton, Toasts } from './ui.jsx';
import { ChangePassword, Login, Register } from './pages/auth.jsx';
import './index.css';

// Route-level code splitting keeps initial mobile bundle lightweight.
const Overview = lazy(() => import('./pages/platform.jsx').then((m) => ({ default: m.Overview })));
const Schools = lazy(() => import('./pages/platform.jsx').then((m) => ({ default: m.Schools })));
const PlatformAudit = lazy(() => import('./pages/platform.jsx').then((m) => ({ default: m.PlatformAudit })));
const Dashboard = lazy(() => import('./pages/school.jsx').then((m) => ({ default: m.Dashboard })));
const Profile = lazy(() => import('./pages/school.jsx').then((m) => ({ default: m.Profile })));
const Users = lazy(() => import('./pages/school.jsx').then((m) => ({ default: m.Users })));
const SchoolAudit = lazy(() => import('./pages/school.jsx').then((m) => ({ default: m.SchoolAudit })));
const StudentsPage = lazy(() => import('./pages/students.jsx').then((m) => ({ default: m.StudentsPage })));
const StaffPage = lazy(() => import('./pages/staff.jsx').then((m) => ({ default: m.StaffPage })));
const AcademicsPage = lazy(() => import('./pages/academics.jsx').then((m) => ({ default: m.AcademicsPage })));
const AttendancePage = lazy(() => import('./pages/attendance.jsx').then((m) => ({ default: m.AttendancePage })));
const FinancePage = lazy(() => import('./pages/finance.jsx').then((m) => ({ default: m.FinancePage })));
const InfrastructurePage = lazy(() => import('./pages/infrastructure.jsx').then((m) => ({ default: m.InfrastructurePage })));
const AssetsPage = lazy(() => import('./pages/assets.jsx').then((m) => ({ default: m.AssetsPage })));
const MaintenancePage = lazy(() => import('./pages/maintenance.jsx').then((m) => ({ default: m.MaintenancePage })));
const InventoryPage = lazy(() => import('./pages/inventory.jsx').then((m) => ({ default: m.InventoryPage })));
const LibraryPage = lazy(() => import('./pages/library.jsx').then((m) => ({ default: m.LibraryPage })));
const TransportPage = lazy(() => import('./pages/transport.jsx').then((m) => ({ default: m.TransportPage })));
const SafetyPage = lazy(() => import('./pages/safety.jsx').then((m) => ({ default: m.SafetyPage })));
const ParentPortal = lazy(() => import('./pages/portal.jsx').then((m) => ({ default: m.ParentPortal })));
const StudentPortal = lazy(() => import('./pages/portal.jsx').then((m) => ({ default: m.StudentPortal })));
const CommunicationPage = lazy(() => import('./pages/communication.jsx').then((m) => ({ default: m.CommunicationPage })));
const DocumentsPage = lazy(() => import('./pages/documents.jsx').then((m) => ({ default: m.DocumentsPage })));
const ReportsPage = lazy(() => import('./pages/reports.jsx').then((m) => ({ default: m.ReportsPage })));

// Route guards shape the interface only. The API enforces access.
function App() {
  const { status, user } = useSelector((s) => s.auth);
  const theme = useSelector((s) => s.ui.theme);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try { localStorage.setItem('theme', theme); } catch { /* storage blocked */ }
  }, [theme]);
  useEffect(() => { refreshSession().catch(() => {}); }, []);

  if (status === 'loading') return <p className="muted grid min-h-dvh place-items-center">Loading…</p>;
  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  if (user.mustChangePassword) return <ChangePassword />;

  const platform = user.role === 'super_admin';
  const can = (permission, element) => (user.permissions.includes(permission) ? element : <Navigate to="/" replace />);
  const home = platform ? '/platform' : '/school';
  return (
    <Suspense fallback={<div className="p-6"><Skeleton rows={5} /></div>}>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/platform" element={can('platform:analytics:read', <Overview />)} />
          <Route path="/platform/schools" element={can('platform:schools:read', <Schools />)} />
          <Route path="/platform/audit" element={can('platform:audit:read', <PlatformAudit />)} />
          <Route path="/school" element={
            user.permissions.includes('school:dashboard:read') ? <Dashboard /> :
              user.permissions.includes('school:portal:parent') ? <ParentPortal /> :
                user.permissions.includes('school:portal:student') ? <StudentPortal /> :
                  <p>Your portal is not available yet.</p>
          } />
          <Route path="/school/students" element={can('school:students:read', <StudentsPage />)} />
          <Route path="/school/staff" element={can('school:staff:read', <StaffPage />)} />
          <Route path="/school/academics" element={can('school:academics:read', <AcademicsPage />)} />
          <Route path="/school/attendance" element={can('school:attendance:read', <AttendancePage />)} />
          <Route path="/school/finance" element={can('school:fees:read', <FinancePage />)} />
          <Route path="/school/infrastructure" element={can('school:infrastructure:read', <InfrastructurePage />)} />
          <Route path="/school/assets" element={can('school:assets:read', <AssetsPage />)} />
          <Route path="/school/maintenance" element={can('school:maintenance:read', <MaintenancePage />)} />
          <Route path="/school/inventory" element={can('school:inventory:read', <InventoryPage />)} />
          <Route path="/school/library" element={can('school:library:read', <LibraryPage />)} />
          <Route path="/school/transport" element={can('school:transport:read', <TransportPage />)} />
          <Route path="/school/safety" element={can('school:safety:read', <SafetyPage />)} />
          <Route path="/school/communication" element={can('school:notifications:read', <CommunicationPage />)} />
          <Route path="/school/documents" element={can('school:documents:read', <DocumentsPage />)} />
          <Route path="/school/reports" element={can('school:reports:read', <ReportsPage />)} />
          <Route path="/school/profile" element={can('school:profile:read', <Profile />)} />
          <Route path="/school/users" element={can('school:users:read', <Users />)} />
          <Route path="/school/audit" element={can('school:audit:read', <SchoolAudit />)} />
        </Route>
        <Route path="*" element={<Navigate to={home} replace />} />
      </Routes>
    </Suspense>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
        <Toasts />
      </BrowserRouter>
    </Provider>
  </StrictMode>
);

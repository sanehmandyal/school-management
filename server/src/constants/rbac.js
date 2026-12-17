// Single catalogue of permissions and roles. It is written to the Permission and
// Role collections at startup, and requests are authorised against those rows.
export const PERMISSIONS = {
  'platform:schools:read': 'View all schools',
  'platform:schools:write': 'Create, approve and change schools',
  'platform:analytics:read': 'View platform analytics',
  'platform:audit:read': 'View platform audit logs',
  'school:dashboard:read': 'View the school dashboard',
  'school:profile:read': 'View the school profile',
  'school:profile:write': 'Edit the school profile',
  'school:users:read': 'View school user accounts',
  'school:users:write': 'Manage school user accounts',
  'school:audit:read': 'View the school audit log',
  'school:students:read': 'View student records',
  'school:students:write': 'Create, edit, promote and transfer students',
  'school:staff:read': 'View staff records, leaves and payroll',
  'school:staff:write': 'Manage staff records, leaves and payroll',
  'school:academics:read': 'View classes, subjects, timetables, exams and homework',
  'school:academics:write': 'Manage classes, subjects, timetables, exams and homework',
  'school:attendance:read': 'View student and staff attendance',
  'school:attendance:write': 'Mark and manage student and staff attendance',
  'school:fees:read': 'View student fees and receipts',
  'school:fees:write': 'Create fees, record payments and issue refunds',
  'school:finance:read': 'View income, expenses and financial reports',
  'school:finance:write': 'Record income and expense transactions',
  'school:infrastructure:read': 'View buildings, floors and rooms',
  'school:infrastructure:write': 'Manage buildings, floors and rooms',
  'school:assets:read': 'View furniture, appliances and assets',
  'school:assets:write': 'Manage assets, assignments and maintenance logs',
  'school:maintenance:read': 'View maintenance and repair requests',
  'school:maintenance:write': 'Report and manage maintenance requests',
  'school:inventory:read': 'View inventory, suppliers and purchase orders',
  'school:inventory:write': 'Manage inventory stock, suppliers and purchases',
  'school:library:read': 'View library books and issue records',
  'school:library:write': 'Manage library books, issues and returns',
  'school:transport:read': 'View buses, routes and student transport',
  'school:transport:write': 'Manage vehicles, routes and fuel logs',
  'school:safety:read': 'View environment and safety inspection reports',
  'school:safety:write': 'Submit and manage safety inspection reports',
  'school:notifications:read': 'View announcements and notifications',
  'school:notifications:write': 'Publish announcements and send notifications',
  'school:documents:read': 'View school documents',
  'school:documents:write': 'Upload and manage school documents',
  'school:reports:read': 'View and export dynamic reports (PDF/Excel)',
  'school:portal:parent': 'Access parent portal for linked children',
  'school:portal:student': 'Access student portal for own records',
};

const basic = ['school:dashboard:read', 'school:profile:read'];
const phase2Read = ['school:students:read', 'school:staff:read', 'school:academics:read', 'school:attendance:read'];
const phase3Read = ['school:fees:read', 'school:finance:read', 'school:infrastructure:read', 'school:assets:read'];
const phase4Read = ['school:maintenance:read', 'school:inventory:read', 'school:library:read', 'school:transport:read', 'school:safety:read'];
const phase5Read = ['school:notifications:read', 'school:documents:read', 'school:reports:read'];

// `rank` stops privilege escalation: you can only manage roles ranked below yours.
export const ROLES = {
  super_admin: { label: 'Super Admin', rank: 100, scope: 'platform', permissions: Object.keys(PERMISSIONS).filter((p) => p.startsWith('platform:')) },
  principal: {
    label: 'School Principal',
    rank: 90,
    scope: 'school',
    permissions: Object.keys(PERMISSIONS).filter((p) => p.startsWith('school:') && !p.startsWith('school:portal:')),
  },
  vice_principal: {
    label: 'Vice Principal',
    rank: 80,
    scope: 'school',
    permissions: [
      ...basic, 'school:profile:write', 'school:users:read', 'school:audit:read',
      ...phase2Read, 'school:students:write', 'school:staff:write', 'school:academics:write', 'school:attendance:write',
      ...phase3Read, 'school:fees:write', 'school:finance:write', 'school:infrastructure:write', 'school:assets:write',
      ...phase4Read, 'school:maintenance:write', 'school:inventory:write', 'school:library:write', 'school:transport:write', 'school:safety:write',
      ...phase5Read, 'school:notifications:write', 'school:documents:write',
    ],
  },
  school_admin: {
    label: 'School Administrator',
    rank: 70,
    scope: 'school',
    permissions: [
      ...basic, 'school:profile:write', 'school:users:read', 'school:users:write',
      ...phase2Read, 'school:students:write', 'school:staff:write', 'school:academics:write', 'school:attendance:write',
      ...phase3Read, 'school:fees:write', 'school:finance:write', 'school:infrastructure:write', 'school:assets:write',
      ...phase4Read, 'school:maintenance:write', 'school:inventory:write', 'school:library:write', 'school:transport:write', 'school:safety:write',
      ...phase5Read, 'school:notifications:write', 'school:documents:write',
    ],
  },
  accountant: {
    label: 'Accountant',
    rank: 50,
    scope: 'school',
    permissions: [...basic, 'school:students:read', 'school:staff:read', 'school:fees:read', 'school:fees:write', 'school:finance:read', 'school:finance:write', 'school:inventory:read', ...phase5Read],
  },
  hr_manager: { label: 'HR Manager', rank: 50, scope: 'school', permissions: [...basic, 'school:users:read', 'school:staff:read', 'school:staff:write', 'school:attendance:read', 'school:attendance:write', ...phase5Read] },
  teacher: { label: 'Teacher', rank: 40, scope: 'school', permissions: [...basic, 'school:students:read', 'school:academics:read', 'school:academics:write', 'school:attendance:read', 'school:attendance:write', 'school:maintenance:read', 'school:maintenance:write', 'school:library:read', 'school:safety:read', 'school:notifications:read', 'school:documents:read'] },
  librarian: { label: 'Librarian', rank: 40, scope: 'school', permissions: [...basic, 'school:students:read', 'school:staff:read', 'school:library:read', 'school:library:write', 'school:notifications:read'] },
  transport_manager: { label: 'Transport Manager', rank: 40, scope: 'school', permissions: [...basic, 'school:students:read', 'school:staff:read', 'school:transport:read', 'school:transport:write', 'school:notifications:read'] },
  inventory_manager: { label: 'Inventory Manager', rank: 40, scope: 'school', permissions: [...basic, 'school:infrastructure:read', 'school:assets:read', 'school:assets:write', 'school:inventory:read', 'school:inventory:write', 'school:notifications:read'] },
  maintenance_staff: { label: 'Maintenance Staff', rank: 30, scope: 'school', permissions: [...basic, 'school:infrastructure:read', 'school:assets:read', 'school:maintenance:read', 'school:maintenance:write', 'school:safety:read', 'school:safety:write', 'school:notifications:read'] },
  parent: { label: 'Parent', rank: 10, scope: 'school', permissions: ['school:portal:parent', 'school:notifications:read'] },
  student: { label: 'Student', rank: 10, scope: 'school', permissions: ['school:portal:student', 'school:notifications:read'] },
};

export const ROLE_KEYS = Object.keys(ROLES);

export const ASSIGNABLE_ROLES = ROLE_KEYS.filter((r) => !['super_admin', 'principal'].includes(r));

export const canManageRole = (actorRole, targetRole) =>
  Boolean(ROLES[actorRole] && ROLES[targetRole]) && ROLES[actorRole].rank > ROLES[targetRole].rank;

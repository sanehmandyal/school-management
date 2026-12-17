# SchoolOS: multi-school management platform (Phase 1)

## What works in this phase
- Super Admin: analytics, create schools and principals, approve, reject, suspend, activate and deactivate, reset principal passwords, audit log
- Public school registration with approval
- Unique School IDs (`SCH-2026-000001`)
- Principal and staff sign-in, forced first password change, lockout, rotating refresh tokens
- School dashboard, school profile, user accounts for staff roles, school audit log
- Tenant isolation and role permissions enforced by the API
- Responsive interface with dark and light themes

## Not built yet
| Phase | Scope |
|---|---|
| 1 (remainder) | School logo, photo and document uploads (needs a storage provider); email delivery of credentials; support requests and announcements |
| 2 | Students, staff records, academics, attendance |
| 3 | Fees, finance, buildings, floors, rooms, assets, QR and barcodes |
| 4 | Maintenance, inventory, library, transport, safety |
| 5 | Parent and student portals, notifications, documents, reports with PDF and Excel export |
| 6 | Subscriptions, payment gateway, MFA, performance, production hardening |

## Verification status
- `npm test` in `server`: 21 tests pass. They need no database; the HTTP tests stub the model methods.
- `npm run test:integration`: written but **not yet run**. It needs a real MongoDB. Run it (or the CI workflow) before trusting this with real data, and before starting Phase 2.

## Run locally
Requires Node 20.19+ (or 22.12+) and Docker (or a MongoDB Atlas connection string).

```bash
docker compose up -d                 # local MongoDB replica set
cd server
cp .env.example .env                 # then set JWT_ACCESS_SECRET
npm ci
SUPER_ADMIN_EMAIL=you@example.com SUPER_ADMIN_PASSWORD='choose-a-long-one-1' npm run create-super-admin
npm run dev
```
In a second terminal:
```bash
cd client && npm ci && npm run dev   # http://localhost:5173
```

## Run the integration tests
```bash
cd server
MONGODB_TEST_URI="mongodb://127.0.0.1:27017/schoolos_test?replicaSet=rs0&directConnection=true" npm run test:integration
```
This drops the named database first.

## Documentation
- [Deployment and backups](docs/DEPLOYMENT.md)
- [Database relationships](docs/DATABASE.md)
- [Environment variables](docs/ENVIRONMENT.md)

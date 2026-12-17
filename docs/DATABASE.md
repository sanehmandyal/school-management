# Database relationships (Phase 1)

```mermaid
erDiagram
  SCHOOL ||--o{ USER : "has (schoolId)"
  SCHOOL ||--o{ AUDITLOG : "scopes (schoolId)"
  USER ||--o{ SESSION : "signs in (userId)"
  USER ||--o{ AUDITLOG : "performs (actorId)"
  ROLE ||--o{ USER : "role = key"
  ROLE }o--o{ PERMISSION : "permissions[] = key"
```

| Collection | Important fields | Indexes |
|---|---|---|
| schools | schoolCode, status, profile | unique schoolCode; status; name; createdAt |
| users | schoolId (null only for super_admin), role, email, passwordHash | unique email; schoolId+role; schoolId+createdAt; one principal per school |
| roles, permissions | key | unique key |
| sessions | userId, family, tokenHash | unique tokenHash; TTL on expiresAt |
| auditlogs | schoolId, actorId, action | schoolId+createdAt; createdAt |
| counters | School ID sequence per year | _id |

## Rules for new collections (Phase 2 onward)
1. `schoolId: { type: ObjectId, ref: 'School', required: true, immutable: true }`
2. `schema.plugin(tenantGuard)`, so an unscoped query throws.
3. Lead compound indexes with `schoolId`; make uniqueness per school, e.g. `{ schoolId: 1, admissionNumber: 1 }`.
4. Take `schoolId` from `req.schoolId`, never from input. Keep input schemas strict.
5. When storing a reference to another record, check that it belongs to the same school.
6. Add a cross-school test for every new route.

The guard covers queries. It does not check `create()`, `save()` or `$lookup` stages, so those need review.

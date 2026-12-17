import '../setupEnv.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';

const uri = process.env.MONGODB_TEST_URI;
if (!uri) throw new Error('Set MONGODB_TEST_URI to run the integration tests');
if (!new URL(uri).pathname.endsWith('_test')) throw new Error('The test database name must end in _test');

const { createApp } = await import('../../src/app.js');
const { connectDatabase, syncRoles } = await import('../../src/config/db.js');
const {
  User, Asset, MaintenanceRequest, InventoryItem, Supplier,
  Purchase, LibraryBook, BookIssue, Vehicle, Route, SafetyInspection,
} = await import('../../src/models/index.js');
const { hashPassword } = await import('../../src/utils/security.js');

const app = createApp();
const PASS = 'Phase4-test-pass-2026';
const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const login = (email, password) => request(app).post('/api/auth/login').send({ email, password });

async function activate(email, temporary) {
  const first = await login(email, temporary);
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const changed = await request(app).post('/api/auth/change-password').set(bearer(first.body.accessToken))
    .send({ currentPassword: temporary, newPassword: PASS });
  assert.equal(changed.status, 200, JSON.stringify(changed.body));
  return changed.body.accessToken;
}

test.before(async () => {
  await connectDatabase(uri);
  await mongoose.connection.dropDatabase();
  for (const model of Object.values(mongoose.models)) {
    await model.createCollection();
    await model.createIndexes();
  }
  await syncRoles();
  await User.create({ name: 'Root', email: 'root4@example.com', role: 'super_admin', mustChangePassword: false, passwordHash: await hashPassword(PASS) });
});
test.after(() => mongoose.disconnect());

test('Phase 4 flows: maintenance, inventory, library, transport, safety & isolation', async (t) => {
  const root = (await login('root4@example.com', PASS)).body.accessToken;
  const createSchool = (name, email) => request(app).post('/api/platform/schools').set(bearer(root))
    .send({ school: { name }, principal: { name: `${name} Principal`, email } });

  const a = (await createSchool('Horizon School', 'horizon@example.com')).body;
  const b = (await createSchool('Summit School', 'summit@example.com')).body;
  const tokenA = await activate('horizon@example.com', a.temporaryPassword);
  const tokenB = await activate('summit@example.com', b.temporaryPassword);

  const studentA = (await request(app).post('/api/school/students').set(bearer(tokenA))
    .send({ admissionNumber: 'H-01', fullName: 'Meera Nair' })).body.student;
  const studentB = (await request(app).post('/api/school/students').set(bearer(tokenB))
    .send({ admissionNumber: 'S-01', fullName: 'Kabir Verma' })).body.student;

  await t.test('maintenance auto-updates asset status & maintenanceHistory', async () => {
    const asset = (await request(app).post('/api/school/assets').set(bearer(tokenA))
      .send({ name: 'AC Unit 1', group: 'electrical_appliance', category: 'AC' })).body.asset;

    const reqCreated = await request(app).post('/api/school/maintenance').set(bearer(tokenA))
      .send({ category: 'ac', assetId: asset._id, description: 'Cooling coil leak', priority: 'high' });
    assert.equal(reqCreated.status, 201);
    assert.match(reqCreated.body.request.requestCode, /^MNT-\d{4}-\d{4}$/);

    const during = await Asset.findOne({ _id: asset._id, schoolId: a.school._id });
    assert.equal(during.status, 'under_maintenance');

    const completed = await request(app).patch(`/api/school/maintenance/${reqCreated.body.request._id}`).set(bearer(tokenA))
      .send({ status: 'completed', repairCost: 3200, completionDetails: 'Refilled gas and sealed coil' });
    assert.equal(completed.status, 200);

    const after = await Asset.findOne({ _id: asset._id, schoolId: a.school._id });
    assert.equal(after.status, 'active');
    assert.equal(after.maintenanceHistory.length, 1);
    assert.equal(after.maintenanceHistory[0].cost, 3200);

    // Cross-school maintenance update blocked
    assert.equal((await request(app).patch(`/api/school/maintenance/${reqCreated.body.request._id}`).set(bearer(tokenB)).send({ status: 'rejected' })).status, 404);
  });

  await t.test('inventory stock moves, low-stock & purchase orders', async () => {
    const sup = (await request(app).post('/api/school/inventory/suppliers').set(bearer(tokenA))
      .send({ name: 'Campus Supplies Co', category: 'stationery' })).body.supplier;
    const item = (await request(app).post('/api/school/inventory/items').set(bearer(tokenA))
      .send({ name: 'Whiteboard Markers', category: 'stationery', unit: 'box', quantity: 5, reorderLevel: 10, supplierId: sup._id })).body.item;

    const low = await request(app).get('/api/school/inventory/items?lowStock=true').set(bearer(tokenA));
    assert.equal(low.body.items.length, 1);

    const po = await request(app).post('/api/school/inventory/purchases').set(bearer(tokenA))
      .send({ supplierId: sup._id, invoiceNumber: 'INV-99', items: [{ itemId: item._id, name: item.name, quantity: 20, unitPrice: 150 }], status: 'received' });
    assert.equal(po.status, 201);
    assert.equal(po.body.purchase.totalAmount, 3000);

    const afterPo = await request(app).get('/api/school/inventory/items').set(bearer(tokenA));
    assert.equal(afterPo.body.items[0].quantity, 25);
  });

  await t.test('library issue & return updates availableCopies atomically', async () => {
    const book = (await request(app).post('/api/school/library/books').set(bearer(tokenA))
      .send({ title: 'Physics Vol 1', author: 'H.C. Verma', quantity: 1 })).body.book;

    const issue = await request(app).post('/api/school/library/issues').set(bearer(tokenA))
      .send({ bookId: book._id, borrowerType: 'student', studentId: studentA._id, dueDate: '2026-12-30' });
    assert.equal(issue.status, 201);

    // No copies left
    const second = await request(app).post('/api/school/library/issues').set(bearer(tokenA))
      .send({ bookId: book._id, borrowerType: 'student', studentId: studentA._id, dueDate: '2026-12-30' });
    assert.equal(second.status, 409);

    const ret = await request(app).post(`/api/school/library/issues/${issue.body.issue._id}/return`).set(bearer(tokenA)).send({});
    assert.equal(ret.status, 200);
    assert.equal(ret.body.issue.status, 'returned');
  });

  await t.test('transport vehicles, routes, safety inspections & tenantGuard', async () => {
    const veh = (await request(app).post('/api/school/transport/vehicles').set(bearer(tokenA))
      .send({ registrationNumber: 'KA-01-AB-9000', model: 'Ashok Leyland', capacity: 45 })).body.vehicle;
    const fuel = await request(app).post(`/api/school/transport/vehicles/${veh._id}/fuel`).set(bearer(tokenA))
      .send({ liters: 50, cost: 4800, odometer: 12000 });
    assert.equal(fuel.status, 200);

    const route = (await request(app).post('/api/school/transport/routes').set(bearer(tokenA))
      .send({ name: 'East Route', vehicleId: veh._id, stops: [{ name: 'City Center', pickupTime: '07:30' }] })).body.route;

    // Cross-school student assignment rejected
    assert.equal((await request(app).post(`/api/school/transport/routes/${route._id}/assign`).set(bearer(tokenA))
      .send({ studentId: studentB._id, stopName: 'City Center' })).status, 400);

    assert.equal((await request(app).post(`/api/school/transport/routes/${route._id}/assign`).set(bearer(tokenA))
      .send({ studentId: studentA._id, stopName: 'City Center' })).status, 200);

    const safety = await request(app).post('/api/school/safety').set(bearer(tokenA))
      .send({ area: 'fire_safety', score: 98, status: 'compliant', findings: 'All extinguishers valid' });
    assert.equal(safety.status, 201);

    await assert.rejects(() => MaintenanceRequest.find({}), /Tenant scope missing/);
    await assert.rejects(() => InventoryItem.find({}), /Tenant scope missing/);
    await assert.rejects(() => Supplier.find({}), /Tenant scope missing/);
    await assert.rejects(() => Purchase.find({}), /Tenant scope missing/);
    await assert.rejects(() => LibraryBook.find({}), /Tenant scope missing/);
    await assert.rejects(() => BookIssue.find({}), /Tenant scope missing/);
    await assert.rejects(() => Vehicle.find({}), /Tenant scope missing/);
    await assert.rejects(() => Route.find({}), /Tenant scope missing/);
    await assert.rejects(() => SafetyInspection.find({}), /Tenant scope missing/);
  });
});

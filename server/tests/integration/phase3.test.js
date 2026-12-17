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
const { User, Fee, Transaction, Building, Floor, Room, Asset } = await import('../../src/models/index.js');
const { hashPassword } = await import('../../src/utils/security.js');

const app = createApp();
const PASS = 'Phase3-test-pass-2026';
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
  await User.create({ name: 'Root', email: 'root3@example.com', role: 'super_admin', mustChangePassword: false, passwordHash: await hashPassword(PASS) });
});
test.after(() => mongoose.disconnect());

test('Phase 3 flows: fees, finance, infrastructure, assets, QR & isolation', async (t) => {
  const root = (await login('root3@example.com', PASS)).body.accessToken;
  const createSchool = (name, email) => request(app).post('/api/platform/schools').set(bearer(root))
    .send({ school: { name }, principal: { name: `${name} Principal`, email } });

  const a = (await createSchool('Maplewood School', 'maple@example.com')).body;
  const b = (await createSchool('Cedarwood School', 'cedar@example.com')).body;
  const tokenA = await activate('maple@example.com', a.temporaryPassword);
  const tokenB = await activate('cedar@example.com', b.temporaryPassword);

  let studentA; let feeA; let buildingA; let buildingB; let floorA; let roomA; let assetA;

  await t.test('fees, partial payment, receipt, refund & finance ledger', async () => {
    studentA = (await request(app).post('/api/school/students').set(bearer(tokenA))
      .send({ admissionNumber: 'M-100', fullName: 'Aarav Patel' })).body.student;

    const createdFee = await request(app).post('/api/school/finance/fees').set(bearer(tokenA))
      .send({ studentId: studentA._id, feeType: 'tuition', title: 'Term 1 Tuition', amount: 10000, concession: 1000, dueDate: '2026-12-31' });
    assert.equal(createdFee.status, 201);
    feeA = createdFee.body.fee;
    assert.match(feeA.feeCode, /^FEE-\d{4}-\d{4}$/);

    // Partial payment (net due = 9000)
    const pay1 = await request(app).post(`/api/school/finance/fees/${feeA._id}/pay`).set(bearer(tokenA))
      .send({ amount: 4000, paymentMethod: 'upi', reference: 'UPI-123' });
    assert.equal(pay1.status, 200);
    assert.equal(pay1.body.fee.status, 'partial');
    assert.match(pay1.body.transaction.receiptNumber, /^RCPT-\d{4}-\d{4}$/);

    // Overpayment rejected
    const over = await request(app).post(`/api/school/finance/fees/${feeA._id}/pay`).set(bearer(tokenA))
      .send({ amount: 6000 });
    assert.equal(over.status, 400);

    // Expense transaction
    const exp = await request(app).post('/api/school/finance/transactions').set(bearer(tokenA))
      .send({ type: 'expense', category: 'utility', amount: 1500, description: 'Electricity bill' });
    assert.equal(exp.status, 201);

    const ledger = await request(app).get('/api/school/finance/transactions').set(bearer(tokenA));
    assert.equal(ledger.status, 200);
    assert.equal(ledger.body.summary.income, 4000);
    assert.equal(ledger.body.summary.expense, 1500);
    assert.equal(ledger.body.summary.netBalance, 2500);

    // Cross-school fee access blocked
    assert.equal((await request(app).post(`/api/school/finance/fees/${feeA._id}/pay`).set(bearer(tokenB)).send({ amount: 100 })).status, 404);
  });

  await t.test('buildings, floors, rooms and cross-school validation', async () => {
    buildingA = (await request(app).post('/api/school/infrastructure/buildings').set(bearer(tokenA))
      .send({ name: 'Main Block', totalFloors: 3 })).body.building;
    buildingB = (await request(app).post('/api/school/infrastructure/buildings').set(bearer(tokenB))
      .send({ name: 'North Wing', totalFloors: 2 })).body.building;

    floorA = (await request(app).post('/api/school/infrastructure/floors').set(bearer(tokenA))
      .send({ buildingId: buildingA._id, floorNumber: 1, name: 'First Floor' })).body.floor;

    // Cross-school buildingId rejected
    const badFloor = await request(app).post('/api/school/infrastructure/floors').set(bearer(tokenA))
      .send({ buildingId: buildingB._id, floorNumber: 1 });
    assert.equal(badFloor.status, 400);

    roomA = (await request(app).post('/api/school/infrastructure/rooms').set(bearer(tokenA))
      .send({ buildingId: buildingA._id, floorId: floorA._id, roomNumber: '101', roomType: 'classroom', capacity: 40 })).body.room;
    assert.match(roomA.roomCode, /^RM-\d{3}$/);
  });

  await t.test('assets, QR code generation, maintenance log & dashboard', async () => {
    const created = await request(app).post('/api/school/assets').set(bearer(tokenA))
      .send({ name: 'Smart Projector', group: 'electrical_appliance', category: 'Projector', brand: 'Epson', roomId: roomA._id, purchasePrice: 45000 });
    assert.equal(created.status, 201);
    assetA = created.body.asset;
    assert.match(assetA.assetCode, /^AST-\d{4}-\d{4}$/);
    assert.ok(assetA.barcodeValue.includes(assetA.assetCode));

    // QR endpoint
    const qr = await request(app).get(`/api/school/assets/${assetA._id}/qr`).set(bearer(tokenA));
    assert.equal(qr.status, 200);
    assert.ok(qr.body.qrDataUrl.startsWith('data:image/png;base64,'));

    // Cross-school QR blocked
    assert.equal((await request(app).get(`/api/school/assets/${assetA._id}/qr`).set(bearer(tokenB))).status, 404);

    // Maintenance log
    const maint = await request(app).post(`/api/school/assets/${assetA._id}/maintenance`).set(bearer(tokenA))
      .send({ description: 'Lamp replaced', cost: 2500, status: 'active' });
    assert.equal(maint.status, 200);
    assert.equal(maint.body.asset.maintenanceHistory.length, 1);

    // Dashboard reflects live Phase 3 data
    const dashA = await request(app).get('/api/school/dashboard').set(bearer(tokenA));
    assert.equal(dashA.status, 200);
    assert.equal(dashA.body.totalBuildings, 1);
    assert.equal(dashA.body.totalClassrooms, 1);
    assert.equal(dashA.body.totalAssets, 1);
    assert.equal(dashA.body.pendingFees, 5000);
    assert.equal(dashA.body.monthlyFeeCollection, 4000);

    // TenantGuard refuses unscoped queries
    await assert.rejects(() => Fee.find({}), /Tenant scope missing/);
    await assert.rejects(() => Transaction.find({}), /Tenant scope missing/);
    await assert.rejects(() => Building.find({}), /Tenant scope missing/);
    await assert.rejects(() => Floor.find({}), /Tenant scope missing/);
    await assert.rejects(() => Room.find({}), /Tenant scope missing/);
    await assert.rejects(() => Asset.find({}), /Tenant scope missing/);
  });
});

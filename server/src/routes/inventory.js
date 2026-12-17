import { Router } from 'express';
import { InventoryItem, Purchase, Staff, Supplier } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { inventoryCreateSchema, purchaseCreateSchema, stockMoveSchema, supplierCreateSchema } from '../validatorsPhase4.js';
import { AppError } from '../utils/errors.js';
import { audit, escapeRegex } from '../utils/http.js';
import { ensureSameSchool, loadTenantDoc, nextTenantCode } from '../utils/tenant.js';

export const inventoryRouter = Router();
const read = requirePermission('school:inventory:read');
const write = requirePermission('school:inventory:write');

inventoryRouter.get('/items', read, async (req, res) => {
  const filter = { schoolId: req.schoolId };
  if (req.query.category) filter.category = String(req.query.category);
  if (req.query.search) {
    const rx = new RegExp(escapeRegex(String(req.query.search)), 'i');
    filter.$or = [{ name: rx }, { itemCode: rx }];
  }
  let items = await InventoryItem.find(filter)
    .populate({ path: 'supplierId', select: 'name', match: { schoolId: req.schoolId } })
    .sort({ name: 1 })
    .lean();
  if (req.query.lowStock === 'true') {
    items = items.filter((i) => i.quantity <= i.reorderLevel);
  }
  res.json({ items });
});

inventoryRouter.post('/items', write, validate(inventoryCreateSchema), async (req, res) => {
  await ensureSameSchool(Supplier, req.input.supplierId, req.schoolId, 'Supplier');
  const itemCode = await nextTenantCode(req.schoolId, 'inventory', 'INV');
  const item = await InventoryItem.create({
    ...req.input,
    schoolId: req.schoolId,
    itemCode,
    history: req.input.quantity > 0 ? [{ type: 'entry', quantity: req.input.quantity, notes: 'Opening stock', recordedBy: req.user._id }] : [],
  });
  await audit(req, 'inventory.item_created', { schoolId: req.schoolId, targetType: 'InventoryItem', targetId: item._id });
  res.status(201).json({ item });
});

inventoryRouter.post('/items/:id/move', write, validate(stockMoveSchema), async (req, res) => {
  const item = await loadTenantDoc(InventoryItem, req.params.id, req.schoolId, 'Inventory item');
  await ensureSameSchool(Staff, req.input.staffId, req.schoolId, 'Staff member');

  if (req.input.type === 'issue') {
    if (item.quantity < req.input.quantity) {
      throw new AppError(400, 'INSUFFICIENT_STOCK', `Only ${item.quantity} ${item.unit} available`);
    }
    item.quantity -= req.input.quantity;
  } else {
    item.quantity += req.input.quantity;
  }
  item.history.push({ ...req.input, date: new Date(), recordedBy: req.user._id });
  await item.save();
  res.json({ item });
});

inventoryRouter.get('/suppliers', read, async (req, res) => {
  const items = await Supplier.find({ schoolId: req.schoolId }).sort({ name: 1 }).lean();
  res.json({ items });
});

inventoryRouter.post('/suppliers', write, validate(supplierCreateSchema), async (req, res) => {
  const supplier = await Supplier.create({ ...req.input, schoolId: req.schoolId });
  res.status(201).json({ supplier });
});

inventoryRouter.get('/purchases', read, async (req, res) => {
  const items = await Purchase.find({ schoolId: req.schoolId })
    .populate({ path: 'supplierId', select: 'name', match: { schoolId: req.schoolId } })
    .sort({ purchaseDate: -1 })
    .limit(100)
    .lean();
  res.json({ items });
});

inventoryRouter.post('/purchases', write, validate(purchaseCreateSchema), async (req, res) => {
  await ensureSameSchool(Supplier, req.input.supplierId, req.schoolId, 'Supplier');
  await Promise.all(req.input.items.map((it) => ensureSameSchool(InventoryItem, it.itemId, req.schoolId, 'Inventory item')));
  const totalAmount = req.input.items.reduce((sum, it) => sum + it.quantity * it.unitPrice, 0);
  const purchaseCode = await nextTenantCode(req.schoolId, 'purchase', 'PO', { withYear: true });

  const purchase = await Purchase.create({ ...req.input, schoolId: req.schoolId, purchaseCode, totalAmount });
  if (req.input.status === 'received') {
    for (const it of req.input.items) {
      if (it.itemId) {
        await InventoryItem.updateOne(
          { _id: it.itemId, schoolId: req.schoolId },
          {
            $inc: { quantity: it.quantity },
            $push: { history: { type: 'entry', quantity: it.quantity, notes: `Purchase ${purchaseCode}`, recordedBy: req.user._id } },
          }
        );
      }
    }
  }
  res.status(201).json({ purchase });
});

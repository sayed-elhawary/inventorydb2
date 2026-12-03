const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const { protect, tenantFilter, getCompanyId, authorizePermission } = require('../middleware/auth');

router.use(protect);
router.use(authorizePermission);

const ensureTenant = (req, res) => {
  if (req.user.role === 'superadmin') {
    res.status(403).json({ message: 'المشرف العام يدير الشركات فقط' });
    return false;
  }
  if (!getCompanyId(req)) {
    res.status(403).json({ message: 'لا توجد شركة مرتبطة بحسابك' });
    return false;
  }
  return true;
};

router.get('/inventory', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const products = await Product.find(tenantFilter(req)).sort({ name: 1 });
    res.json(products);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

router.get('/movements', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const { from, to, productId, type } = req.query;
    const filter = { ...tenantFilter(req) };
    if (productId) filter.product = productId;
    if (type) filter.type = type;

    const dateFilter = {};
    if (from) {
      const d = new Date(from);
      d.setHours(0, 0, 0, 0);
      dateFilter.$gte = d;
    }
    if (to) {
      const d = new Date(to);
      d.setHours(23, 59, 59, 999);
      dateFilter.$lte = d;
    }
    if (Object.keys(dateFilter).length) filter.createdAt = dateFilter;

    const movements = await StockMovement.find(filter)
      .populate('createdBy', 'username name')
      .sort({ createdAt: -1 })
      .limit(500);
    res.json(movements);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;

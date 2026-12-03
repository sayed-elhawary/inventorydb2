const express = require('express');
const router = express.Router();
const PosSession = require('../models/PosSession');
const Invoice = require('../models/Invoice');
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

async function enrichSession(session, companyId) {
  if (!session) return null;
  const obj = session.toObject ? session.toObject() : { ...session };

  if (obj.status === 'open') {
    const sales = await Invoice.find({
      company: companyId || obj.company,
      type: 'sale',
      createdAt: { $gte: obj.openedAt },
    });
    const totalSales = sales.reduce((s, i) => s + (i.total || 0), 0);
    const totalCashSales = sales.reduce((s, i) => s + (i.paidAmount || 0), 0);
    obj.totalSales = totalSales;
    obj.totalCashSales = totalCashSales;
    obj.salesCount = sales.length;
    obj.currentCash = (obj.openingCash || 0) + totalCashSales;
    obj.expectedCash = obj.currentCash;
  } else {
    obj.currentCash = obj.closingCash ?? obj.expectedCash ?? 0;
  }
  return obj;
}

router.get('/current', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const session = await PosSession.findOne({ status: 'open', ...tenantFilter(req) })
      .populate('openedBy', 'username name');
    res.json(await enrichSession(session, getCompanyId(req)));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

router.post('/open', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const existing = await PosSession.findOne({ status: 'open', ...tenantFilter(req) });
    if (existing) {
      return res.status(400).json({ message: 'يوجد جلسة مفتوحة بالفعل: ' + existing.serialNumber });
    }
    const session = await PosSession.create({
      company: getCompanyId(req),
      openedBy: req.user._id,
      openingCash: Number(req.body.openingCash) || 0,
      notes: req.body.notes || '',
    });
    const populated = await PosSession.findById(session._id).populate('openedBy', 'username name');
    res.status(201).json(await enrichSession(populated, getCompanyId(req)));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

router.post('/:id/close', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const session = await PosSession.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!session || session.status !== 'open') {
      return res.status(400).json({ message: 'الجلسة غير مفتوحة' });
    }

    const sales = await Invoice.find({
      ...tenantFilter(req),
      type: 'sale',
      createdAt: { $gte: session.openedAt },
    });

    const totalSales = sales.reduce((s, i) => s + (i.total || 0), 0);
    const totalCashSales = sales.reduce((s, i) => s + (i.paidAmount || 0), 0);

    const closingCash = Number(req.body.closingCash) || 0;
    const expectedCash = (session.openingCash || 0) + totalCashSales;
    const difference = closingCash - expectedCash;

    session.status = 'closed';
    session.closedBy = req.user._id;
    session.closedAt = new Date();
    session.closingCash = closingCash;
    session.expectedCash = expectedCash;
    session.difference = difference;
    session.totalSales = totalSales;
    session.totalCashSales = totalCashSales;
    session.salesCount = sales.length;
    session.notes = (session.notes || '') + (req.body.notes ? ' | ' + req.body.notes : '');
    await session.save();

    const populated = await PosSession.findById(session._id)
      .populate('openedBy', 'username name')
      .populate('closedBy', 'username name');
    res.json(await enrichSession(populated, getCompanyId(req)));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

router.get('/sessions', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const { from, to } = req.query;
    const filter = { ...tenantFilter(req) };
    if (from || to) {
      filter.openedAt = {};
      if (from) {
        const d = new Date(from);
        d.setHours(0, 0, 0, 0);
        filter.openedAt.$gte = d;
      }
      if (to) {
        const d = new Date(to);
        d.setHours(23, 59, 59, 999);
        filter.openedAt.$lte = d;
      }
    }
    const sessions = await PosSession.find(filter)
      .populate('openedBy', 'username name')
      .populate('closedBy', 'username name')
      .sort({ openedAt: -1 })
      .limit(100);
    res.json(sessions);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;

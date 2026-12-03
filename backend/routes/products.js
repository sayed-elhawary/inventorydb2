const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const Product = require('../models/Product');
const { protect, tenantFilter, getCompanyId, authorizePermission } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.use(protect);
router.use(authorizePermission);

const ensureTenant = (req, res) => {
  if (req.user.role === 'superadmin') {
    res.status(403).json({ message: 'المشرف العام يدير الشركات فقط، ليس بيانات التشغيل' });
    return false;
  }
  if (!getCompanyId(req)) {
    res.status(403).json({ message: 'لا توجد شركة مرتبطة بحسابك' });
    return false;
  }
  return true;
};

router.get('/', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const products = await Product.find(tenantFilter(req))
      .sort({ createdAt: -1 })
      .populate('createdBy', 'username name');
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/stats', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const filter = tenantFilter(req);
    const totalProducts = await Product.countDocuments(filter);
    const totalStock = await Product.aggregate([
      { $match: filter },
      { $group: { _id: null, total: { $sum: '$currentBalance' } } },
    ]);
    const totalValue = await Product.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          purchaseValue: { $sum: { $multiply: ['$currentBalance', '$purchasePrice'] } },
          sellingValue: { $sum: { $multiply: ['$currentBalance', '$sellingPrice'] } },
        },
      },
    ]);

    const zeroStock = await Product.countDocuments({ ...filter, currentBalance: { $lte: 0 } });
    const lowStock = await Product.countDocuments({ ...filter, currentBalance: { $gt: 0, $lte: 5 } });

    res.json({
      totalProducts,
      totalStock: totalStock[0]?.total || 0,
      purchaseValue: totalValue[0]?.purchaseValue || 0,
      sellingValue: totalValue[0]?.sellingValue || 0,
      zeroStock,
      lowStock,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const product = await Product.findOne({ _id: req.params.id, ...tenantFilter(req) }).populate(
      'createdBy',
      'username name'
    );
    if (!product) {
      return res.status(404).json({ message: 'الصنف غير موجود' });
    }
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.post(
  '/',
  upload.array('images', 5),
  [
    body('name').trim().notEmpty().withMessage('اسم الصنف مطلوب'),
    body('packagingType').trim().notEmpty().withMessage('نوع التعبئة مطلوب'),
    body('openingBalance').isFloat({ min: 0 }).withMessage('الرصيد الافتتاحي غير صالح'),
    body('purchasePrice').isFloat({ min: 0 }).withMessage('سعر الشراء غير صالح'),
    body('sellingPrice').isFloat({ min: 0 }).withMessage('سعر البيع غير صالح'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      if (!ensureTenant(req, res)) return;
      const companyId = getCompanyId(req);
      const { name, packagingType, openingBalance, purchasePrice, sellingPrice, barcode } = req.body;
      let units = [{ name: packagingType, factor: 1 }];
      if (req.body.units) {
        try {
          const parsed = typeof req.body.units === 'string' ? JSON.parse(req.body.units) : req.body.units;
          if (!Array.isArray(parsed)) return res.status(400).json({ message: 'تعريف الوحدات غير صالح' });
          units = parsed;
        } catch {
          return res.status(400).json({ message: 'تعريف الوحدات غير صالح' });
        }
      }
      if (!units.some((u) => Number(u.factor) === 1 && String(u.name).trim() === packagingType)) {
        units.unshift({ name: packagingType, factor: 1 });
      }
      const images = req.files ? req.files.map((f) => f.filename) : [];

      const product = await Product.create({
        company: companyId,
        name,
        packagingType,
        units,
        openingBalance: Number(openingBalance),
        purchasePrice: Number(purchasePrice),
        sellingPrice: Number(sellingPrice),
        barcode: barcode || '',
        images,
        createdBy: req.user._id,
      });

      res.status(201).json(product);
    } catch (error) {
      res.status(500).json({ message: error.message });
    }
  }
);

router.put('/:id', upload.array('images', 5), async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const product = await Product.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!product) {
      return res.status(404).json({ message: 'الصنف غير موجود' });
    }

    const { name, packagingType, openingBalance, purchasePrice, sellingPrice, barcode, currentBalance } =
      req.body;

    if (name) product.name = name;
    if (packagingType) product.packagingType = packagingType;
    if (req.body.units) {
      try {
        const parsed = typeof req.body.units === 'string' ? JSON.parse(req.body.units) : req.body.units;
        if (!Array.isArray(parsed)) return res.status(400).json({ message: 'تعريف الوحدات غير صالح' });
        product.units = parsed;
      } catch {
        return res.status(400).json({ message: 'تعريف الوحدات غير صالح' });
      }
    }
    if (openingBalance !== undefined) product.openingBalance = Number(openingBalance);
    if (currentBalance !== undefined) product.currentBalance = Number(currentBalance);
    if (purchasePrice !== undefined) product.purchasePrice = Number(purchasePrice);
    if (sellingPrice !== undefined) product.sellingPrice = Number(sellingPrice);
    if (barcode !== undefined) product.barcode = barcode;

    if (req.files && req.files.length > 0) {
      const newImages = req.files.map((f) => f.filename);
      product.images = [...product.images, ...newImages];
    }

    await product.save();
    res.json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    if (!ensureTenant(req, res)) return;
    const product = await Product.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!product) {
      return res.status(404).json({ message: 'الصنف غير موجود' });
    }
    await product.deleteOne();
    res.json({ message: 'تم حذف الصنف' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;

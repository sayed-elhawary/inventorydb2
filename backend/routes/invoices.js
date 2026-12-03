const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const Invoice = require('../models/Invoice');
const Product = require('../models/Product');
const Client = require('../models/Client');
const Supplier = require('../models/Supplier');
const Transaction = require('../models/Transaction');
const { protect, tenantFilter, getCompanyId, authorizePermission } = require('../middleware/auth');
const StockMovement = require('../models/StockMovement');

async function logStockMove(req, product, type, quantity, reference, userId, note) {
  try {
    await StockMovement.create({
      company: getCompanyId(req),
      product: product._id,
      productName: product.name,
      productSerial: product.serialNumber,
      type,
      quantity,
      balanceAfter: product.currentBalance,
      reference: reference || '',
      note: note || '',
      createdBy: userId,
    });
  } catch (e) {
    console.error('Stock movement log error:', e.message);
  }
}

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

router.use((req, res, next) => {
  if (!ensureTenant(req, res)) return;
  next();
});

// Search / list invoices
router.get('/', async (req, res) => {
  try {
    const { type, q } = req.query;
    const filter = {};
    if (type) filter.type = type;

    Object.assign(filter, tenantFilter(req));
    let invoices = await Invoice.find(filter)
      .populate('supplier', 'name serialNumber')
      .populate('client', 'name serialNumber phone')
      .populate('createdBy', 'username name')
      .sort({ createdAt: -1 })
      .limit(200);

    if (q && q.trim()) {
      const term = q.trim().toLowerCase();
      invoices = invoices.filter((inv) => {
        const inSerial = inv.serialNumber?.toLowerCase().includes(term);
        const inCustomer = inv.customerName?.toLowerCase().includes(term);
        const inClient = inv.client?.name?.toLowerCase().includes(term);
        const inSupplier = inv.supplier?.name?.toLowerCase().includes(term);
        const inItems = inv.items?.some(
          (it) =>
            it.productName?.toLowerCase().includes(term) ||
            it.barcode?.toLowerCase().includes(term) ||
            it.productSerial?.toLowerCase().includes(term)
        );
        return inSerial || inCustomer || inClient || inSupplier || inItems;
      });
    }

    res.json(invoices);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Stats for accounts page
router.get('/stats', async (req, res) => {
  try {
    const purchases = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'purchase' } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          total: { $sum: '$total' },
          paid: { $sum: '$paidAmount' },
          remaining: { $sum: '$remainingAmount' },
        },
      },
    ]);

    // All sales
    const sales = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'sale' } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          total: { $sum: '$total' },
          paid: { $sum: '$paidAmount' },
          remaining: { $sum: '$remainingAmount' },
          discount: { $sum: '$discount' },
        },
      },
    ]);

    // Cash / walk-in sales (no registered client)
    const cashSales = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'sale', client: null } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          total: { $sum: '$total' },
          paid: { $sum: '$paidAmount' },
          remaining: { $sum: '$remainingAmount' },
          discount: { $sum: '$discount' },
        },
      },
    ]);

    // Credit / deferred sales (registered client)
    const creditSales = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'sale', client: { $ne: null } } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          total: { $sum: '$total' },
          paid: { $sum: '$paidAmount' },
          remaining: { $sum: '$remainingAmount' },
          discount: { $sum: '$discount' },
        },
      },
    ]);

    // Gross profit approximation from sale items (revenue - cost of goods)
    // Uses costPrice stored on items (falls back to 0 for old invoices)
    const profitAgg = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'sale' } },
      { $unwind: '$items' },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$items.total' },
          cogs: { $sum: { $multiply: ['$items.quantity', { $ifNull: ['$items.costPrice', 0] }] } },
        },
      },
    ]);

    // Cash profit only
    const cashProfitAgg = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'sale', client: null } },
      { $unwind: '$items' },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$items.total' },
          cogs: { $sum: { $multiply: ['$items.quantity', { $ifNull: ['$items.costPrice', 0] }] } },
        },
      },
    ]);

    // Credit profit
    const creditProfitAgg = await Invoice.aggregate([
      { $match: tenantFilter(req) },
      { $match: { type: 'sale', client: { $ne: null } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: null,
          revenue: { $sum: '$items.total' },
          cogs: { $sum: { $multiply: ['$items.quantity', { $ifNull: ['$items.costPrice', 0] }] } },
        },
      },
    ]);

    const clientsDebt = await Client.aggregate([
      { $match: tenantFilter(req) },
      { $group: { _id: null, total: { $sum: '$currentBalance' } } },
    ]);
    const suppliersDebt = await Supplier.aggregate([
      { $match: tenantFilter(req) },
      { $group: { _id: null, total: { $sum: '$currentBalance' } } },
    ]);

    // Zero / low stock for dashboard indicators
    const Product = require('../models/Product');
    const zeroStock = await Product.countDocuments({ ...tenantFilter(req), currentBalance: { $lte: 0 } });
    const lowStock = await Product.countDocuments({ ...tenantFilter(req), currentBalance: { $gt: 0, $lte: 5 } });

    const salesData = sales[0] || { count: 0, total: 0, paid: 0, remaining: 0, discount: 0 };
    const cashData = cashSales[0] || { count: 0, total: 0, paid: 0, remaining: 0, discount: 0 };
    const creditData = creditSales[0] || { count: 0, total: 0, paid: 0, remaining: 0, discount: 0 };
    const profitData = profitAgg[0] || { revenue: 0, cogs: 0 };
    const cashProfitData = cashProfitAgg[0] || { revenue: 0, cogs: 0 };
    const creditProfitData = creditProfitAgg[0] || { revenue: 0, cogs: 0 };

    // Gross profit = items revenue - cogs, then subtract total discounts (approx)
    const totalDiscount = salesData.discount || 0;
    const grossProfit = (profitData.revenue || 0) - (profitData.cogs || 0) - totalDiscount;
    const cashGrossProfit = (cashProfitData.revenue || 0) - (cashProfitData.cogs || 0) - (cashData.discount || 0);
    const creditGrossProfit = (creditProfitData.revenue || 0) - (creditProfitData.cogs || 0) - (creditData.discount || 0);

    res.json({
      purchases: purchases[0] || { count: 0, total: 0, paid: 0, remaining: 0 },
      sales: salesData,
      cashSales: cashData,
      creditSales: creditData,
      clientsDebt: clientsDebt[0]?.total || 0,
      suppliersDebt: suppliersDebt[0]?.total || 0,
      profit: {
        gross: grossProfit,
        cash: cashGrossProfit,
        credit: creditGrossProfit,
        cogs: profitData.cogs || 0,
        revenue: profitData.revenue || 0,
      },
      indicators: {
        zeroStock,
        lowStock,
        collectionRate: salesData.total > 0 ? Math.round((salesData.paid / salesData.total) * 100) : 0,
        creditRatio: salesData.total > 0 ? Math.round((creditData.total / salesData.total) * 100) : 0,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get one
router.get('/:id', async (req, res) => {
  try {
    const invoice = await Invoice.findOne({ _id: req.params.id, ...tenantFilter(req) })
      .populate('supplier', 'name serialNumber phone')
      .populate('client', 'name serialNumber phone invoiceLimit currentBalance')
      .populate('createdBy', 'username name');
    if (!invoice) return res.status(404).json({ message: 'الفاتورة غير موجودة' });
    res.json(invoice);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Create purchase invoice
router.post('/purchase', async (req, res) => {
  try {
    const { supplierId, items, paidAmount, discount, notes } = req.body;

    if (!supplierId) return res.status(400).json({ message: 'المورد مطلوب' });
    if (!items || !items.length) return res.status(400).json({ message: 'أضف صنفاً واحداً على الأقل' });

    const supplier = await Supplier.findOne({ _id: supplierId, ...tenantFilter(req) });
    if (!supplier) return res.status(404).json({ message: 'المورد غير موجود' });

    const invoiceItems = [];
    for (const item of items) {
      const product = await Product.findOne({ _id: item.productId, ...tenantFilter(req) });
      if (!product) return res.status(404).json({ message: `الصنف غير موجود: ${item.productId}` });

      const enteredQty = Number(item.quantity);
      const factor = Number(item.unitFactor || 1);
      const price = Number(item.unitPrice);
      if (!Number.isFinite(enteredQty) || enteredQty <= 0 || !Number.isFinite(factor) || factor <= 0 || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ message: 'الكمية أو الوحدة أو السعر غير صالح' });
      }
      const productUnits = Array.isArray(product.units) && product.units.length
        ? product.units
        : [{ name: product.packagingType || 'وحدة', factor: 1 }];
      const requestedUnitName = item.unitName || product.packagingType || 'وحدة';
      const selectedUnit = productUnits.find((u) => u.name === requestedUnitName && Math.abs(Number(u.factor) - factor) < 1e-9);
      if (!selectedUnit) return res.status(400).json({ message: `الوحدة المحددة غير معرفة للصنف "${product.name}"` });

      // التحويل لوحدة التعبئة الأساسية: 1 علبة = 4 شرائط، شراء شريط = 0.25 علبة.
      const baseQty = enteredQty / factor;
      const baseUnitPrice = price * factor;
      product.currentBalance = Number((Number(product.currentBalance || 0) + baseQty).toFixed(6));
      if (price > 0) product.purchasePrice = baseUnitPrice;
      await product.save();
      await logStockMove(req, product, 'purchase', baseQty, 'purchase', req.user._id, `${enteredQty} ${selectedUnit.name}`);

      invoiceItems.push({
        product: product._id,
        productName: product.name,
        productSerial: product.serialNumber,
        barcode: product.barcode || '',
        quantity: baseQty,
        enteredQuantity: enteredQty,
        unitName: selectedUnit.name,
        unitFactor: factor,
        unitPrice: price,
        costPrice: baseUnitPrice,
        total: enteredQty * price,
      });
    }

    const paid = Number(paidAmount) || 0;
    const disc = Number(discount) || 0;

    const invoice = await Invoice.create({
        company: getCompanyId(req),
      type: 'purchase',
      supplier: supplier._id,
      items: invoiceItems,
      discount: disc,
      paidAmount: paid,
      notes: notes || '',
      createdBy: req.user._id,
    });

    // Update supplier balance: total - paid = remaining debt to supplier
    const remaining = invoice.remainingAmount;
    if (remaining > 0) {
      supplier.currentBalance = (supplier.currentBalance || 0) + remaining;
      await supplier.save();

      await Transaction.create({
        company: getCompanyId(req),
        partyType: 'supplier',
        partyId: supplier._id,
        partyModel: 'Supplier',
        type: 'debit',
        amount: remaining,
        note: `فاتورة شراء ${invoice.serialNumber}`,
        reference: invoice.serialNumber,
        createdBy: req.user._id,
      });
    }

    // If paid something, record credit
    if (paid > 0) {
      await Transaction.create({
        company: getCompanyId(req),
        partyType: 'supplier',
        partyId: supplier._id,
        partyModel: 'Supplier',
        type: 'credit',
        amount: paid,
        note: `دفعة على فاتورة ${invoice.serialNumber}`,
        reference: invoice.serialNumber,
        createdBy: req.user._id,
      });
      // paid already reduced remaining in invoice; supplier balance only got remaining added above
      // Actually: we should think: purchase increases what we owe by TOTAL, payment decreases by PAID
      // Better recalculate:
    }

    // Fix supplier balance logic properly:
    // Purchase total increases debt, paid decreases debt
    // We already added remaining (= total - paid). That's correct.
    // But we also created a credit transaction for paid for the statement visibility.
    // Don't double-subtract from balance.

    const populated = await Invoice.findOne({ _id: invoice._id })
      .populate('supplier', 'name serialNumber phone')
      .populate('createdBy', 'username name');

    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Create sale invoice
router.post('/sale', async (req, res) => {
  try {
    const { clientId, customerName, items, paidAmount, discount, notes } = req.body;

    if (!items || !items.length) return res.status(400).json({ message: 'أضف صنفاً واحداً على الأقل' });

    let client = null;
    if (clientId) {
      client = await Client.findOne({ _id: clientId, ...tenantFilter(req) });
      if (!client) return res.status(404).json({ message: 'العميل غير موجود' });
    }

    const invoiceItems = [];
    const stockChanges = [];
    for (const item of items) {
      const product = await Product.findOne({ _id: item.productId, ...tenantFilter(req) });
      if (!product) return res.status(404).json({ message: 'الصنف غير موجود' });

      const enteredQty = Number(item.quantity);
      const factor = Number(item.unitFactor || 1);
      const price = Number(item.unitPrice);
      if (!Number.isFinite(enteredQty) || enteredQty <= 0 || !Number.isFinite(factor) || factor <= 0 || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ message: 'الكمية أو الوحدة أو السعر غير صالح' });
      }
      const productUnits = Array.isArray(product.units) && product.units.length
        ? product.units
        : [{ name: product.packagingType || 'وحدة', factor: 1 }];
      const requestedUnitName = item.unitName || product.packagingType || 'وحدة';
      const selectedUnit = productUnits.find((u) => u.name === requestedUnitName && Math.abs(Number(u.factor) - factor) < 1e-9);
      if (!selectedUnit) return res.status(400).json({ message: `الوحدة المحددة غير معرفة للصنف "${product.name}"` });

      const baseQty = enteredQty / factor;
      const available = Number(product.currentBalance || 0);
      if (available + 1e-9 < baseQty) {
        return res.status(400).json({
          message: `رصيد غير كافٍ للصنف "${product.name}" — المتاح: ${available} ${product.packagingType || ''}`,
        });
      }

      product.currentBalance = Number((available - baseQty).toFixed(6));
      await product.save();
      stockChanges.push({ productId: product._id, baseQty });
      await logStockMove(req, product, 'sale', -baseQty, 'sale', req.user._id, `${enteredQty} ${selectedUnit.name}`);

      invoiceItems.push({
        product: product._id,
        productName: product.name,
        productSerial: product.serialNumber,
        barcode: product.barcode || '',
        quantity: baseQty,
        enteredQuantity: enteredQty,
        unitName: selectedUnit.name,
        unitFactor: factor,
        unitPrice: price,
        costPrice: product.purchasePrice || 0,
        total: enteredQty * price,
      });
    }

    const paid = Number(paidAmount) || 0;
    const disc = Number(discount) || 0;

    // Pre-calc total for limit check
    const subtotal = invoiceItems.reduce((s, i) => s + i.total, 0);
    const total = Math.max(0, subtotal - disc);
    const remaining = Math.max(0, total - paid);

    if (client && client.invoiceLimit > 0) {
      const newBalance = (client.currentBalance || 0) + remaining;
      if (newBalance > client.invoiceLimit) {
        // rollback stock
        for (const item of items) {
          const product = await Product.findOne({ _id: item.productId, ...tenantFilter(req) });
          if (product) {
            product.currentBalance += Number(item.quantity) / Number(item.unitFactor || 1);
            await product.save();
          }
        }
        return res.status(400).json({
          message: `تجاوز حد الفواتير للعميل. الرصيد الحالي ${client.currentBalance} + المتبقي ${remaining} > الليمت ${client.invoiceLimit}`,
        });
      }
    }

    const invoice = await Invoice.create({
        company: getCompanyId(req),
      type: 'sale',
      client: client?._id,
      customerName: client ? client.name : (customerName || 'عميل نقدي'),
      items: invoiceItems,
      discount: disc,
      paidAmount: paid,
      notes: notes || '',
      createdBy: req.user._id,
    });

    if (client && remaining > 0) {
      client.currentBalance = (client.currentBalance || 0) + remaining;
      await client.save();

      await Transaction.create({
        company: getCompanyId(req),
        partyType: 'client',
        partyId: client._id,
        partyModel: 'Client',
        type: 'debit',
        amount: remaining,
        note: `فاتورة بيع ${invoice.serialNumber}`,
        reference: invoice.serialNumber,
        createdBy: req.user._id,
      });
    }

    if (client && paid > 0) {
      await Transaction.create({
        company: getCompanyId(req),
        partyType: 'client',
        partyId: client._id,
        partyModel: 'Client',
        type: 'credit',
        amount: paid,
        note: `دفعة على فاتورة ${invoice.serialNumber}`,
        reference: invoice.serialNumber,
        createdBy: req.user._id,
      });
    }

    const populated = await Invoice.findOne({ _id: invoice._id })
      .populate('client', 'name serialNumber phone')
      .populate('createdBy', 'username name');

    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Add payment to existing invoice
router.post('/:id/payment', async (req, res) => {
  try {
    const { amount } = req.body;
    const pay = Number(amount);
    if (!pay || pay <= 0) return res.status(400).json({ message: 'مبلغ غير صالح' });

    const invoice = await Invoice.findOne({ _id: req.params.id, ...tenantFilter(req) });
    if (!invoice) return res.status(404).json({ message: 'الفاتورة غير موجودة' });
    if (invoice.remainingAmount <= 0) return res.status(400).json({ message: 'الفاتورة مدفوعة بالكامل' });

    const actualPay = Math.min(pay, invoice.remainingAmount);
    invoice.paidAmount += actualPay;
    await invoice.save();

    if (invoice.type === 'sale' && invoice.client) {
      const client = await Client.findOne({ _id: invoice.client, ...tenantFilter(req) });
      if (client) {
        client.currentBalance = Math.max(0, (client.currentBalance || 0) - actualPay);
        await client.save();
        await Transaction.create({
        company: getCompanyId(req),
          partyType: 'client',
          partyId: client._id,
          partyModel: 'Client',
          type: 'credit',
          amount: actualPay,
          note: `تسديد على فاتورة ${invoice.serialNumber}`,
          reference: invoice.serialNumber,
          createdBy: req.user._id,
        });
      }
    }

    if (invoice.type === 'purchase' && invoice.supplier) {
      const supplier = await Supplier.findOne({ _id: invoice.supplier, ...tenantFilter(req) });
      if (supplier) {
        supplier.currentBalance = Math.max(0, (supplier.currentBalance || 0) - actualPay);
        await supplier.save();
        await Transaction.create({
        company: getCompanyId(req),
          partyType: 'supplier',
          partyId: supplier._id,
          partyModel: 'Supplier',
          type: 'credit',
          amount: actualPay,
          note: `تسديد على فاتورة ${invoice.serialNumber}`,
          reference: invoice.serialNumber,
          createdBy: req.user._id,
        });
      }
    }

    res.json(invoice);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ========== Returns ==========


async function logMovement({ product, type, quantity, reference, note, userId }) {
  await StockMovement.create({
        company: getCompanyId(req),
    product: product._id,
    productName: product.name,
    productSerial: product.serialNumber,
    type,
    quantity,
    balanceAfter: product.currentBalance,
    reference: reference || '',
    note: note || '',
    createdBy: userId,
  });
}

// Purchase return - return goods to supplier (decrease stock)
router.post('/purchase-return', async (req, res) => {
  try {
    const { supplierId, items, refundAmount, notes } = req.body;
    if (!supplierId) return res.status(400).json({ message: 'المورد مطلوب' });
    if (!items?.length) return res.status(400).json({ message: 'أضف أصنافاً' });

    const supplier = await Supplier.findOne({ _id: supplierId, ...tenantFilter(req) });
    if (!supplier) return res.status(404).json({ message: 'المورد غير موجود' });

    const invoiceItems = [];
    for (const item of items) {
      const product = await Product.findOne({ _id: item.productId, ...tenantFilter(req) });
      if (!product) return res.status(404).json({ message: 'صنف غير موجود' });
      const qty = Number(item.quantity);
      const price = Number(item.unitPrice);
      if (qty <= 0) return res.status(400).json({ message: 'كمية غير صالحة' });
      if ((product.currentBalance || 0) < qty) {
        return res.status(400).json({ message: `رصيد غير كافٍ: ${product.name}` });
      }
      product.currentBalance -= qty;
      await product.save();
      await logMovement({
        product, type: 'purchase_return', quantity: -qty,
        reference: 'PR-pending', note: notes || '', userId: req.user._id,
      });
      invoiceItems.push({
        product: product._id, productName: product.name,
        productSerial: product.serialNumber, barcode: product.barcode || '',
        quantity: qty, unitPrice: price, total: qty * price,
      });
    }

    const refund = Number(refundAmount) || 0;
    const invoice = await Invoice.create({
        company: getCompanyId(req),
      type: 'purchase',
      supplier: supplier._id,
      items: invoiceItems,
      paidAmount: 0,
      discount: 0,
      notes: 'مرتجع شراء | ' + (notes || ''),
      createdBy: req.user._id,
    });
    // Mark totals as negative conceptually - store positive but note is return
    // Adjust supplier: we return goods so they owe us less / we owe less
    const retTotal = invoiceItems.reduce((s, i) => s + i.total, 0);
    supplier.currentBalance = (supplier.currentBalance || 0) - retTotal + refund;
    await supplier.save();

    if (retTotal > 0) {
      await Transaction.create({
        company: getCompanyId(req),
        partyType: 'supplier', partyId: supplier._id, partyModel: 'Supplier',
        type: 'credit', amount: retTotal,
        note: `مرتجع شراء ${invoice.serialNumber}`, reference: invoice.serialNumber,
        createdBy: req.user._id,
      });
    }

    res.status(201).json(invoice);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// Sale return - customer returns goods (increase stock)
router.post('/sale-return', async (req, res) => {
  try {
    const { clientId, customerName, items, refundAmount, notes } = req.body;
    if (!items?.length) return res.status(400).json({ message: 'أضف أصنافاً' });

    let client = null;
    if (clientId) {
      client = await Client.findOne({ _id: clientId, ...tenantFilter(req) });
      if (!client) return res.status(404).json({ message: 'العميل غير موجود' });
    }

    const invoiceItems = [];
    for (const item of items) {
      const product = await Product.findOne({ _id: item.productId, ...tenantFilter(req) });
      if (!product) return res.status(404).json({ message: 'صنف غير موجود' });
      const qty = Number(item.quantity);
      const price = Number(item.unitPrice);
      if (qty <= 0) return res.status(400).json({ message: 'كمية غير صالحة' });
      product.currentBalance = (product.currentBalance || 0) + qty;
      await product.save();
      await logMovement({
        product, type: 'sale_return', quantity: qty,
        reference: 'SR-pending', note: notes || '', userId: req.user._id,
      });
      invoiceItems.push({
        product: product._id, productName: product.name,
        productSerial: product.serialNumber, barcode: product.barcode || '',
        quantity: qty, unitPrice: price, total: qty * price,
      });
    }

    const refund = Number(refundAmount) || 0;
    const invoice = await Invoice.create({
        company: getCompanyId(req),
      type: 'sale',
      client: client?._id,
      customerName: client ? client.name : (customerName || 'مرتجع'),
      items: invoiceItems,
      paidAmount: 0,
      notes: 'مرتجع بيع | ' + (notes || ''),
      createdBy: req.user._id,
    });

    const retTotal = invoiceItems.reduce((s, i) => s + i.total, 0);
    if (client) {
      client.currentBalance = (client.currentBalance || 0) - retTotal + refund;
      await client.save();
      await Transaction.create({
        company: getCompanyId(req),
        partyType: 'client', partyId: client._id, partyModel: 'Client',
        type: 'credit', amount: retTotal,
        note: `مرتجع بيع ${invoice.serialNumber}`, reference: invoice.serialNumber,
        createdBy: req.user._id,
      });
    }

    res.status(201).json(invoice);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;

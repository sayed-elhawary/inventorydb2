const mongoose = require('mongoose');

const invoiceItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  productName: { type: String, required: true },
  productSerial: { type: String, default: '' },
  barcode: { type: String, default: '' },
  // quantity = الكمية المحولة لوحدة التعبئة الأساسية (للمخزون والتكلفة)
  quantity: { type: Number, required: true, min: 0.000001 },
  enteredQuantity: { type: Number, default: 0, min: 0 },
  unitName: { type: String, default: '' },
  unitFactor: { type: Number, default: 1, min: 0.000001 },
  unitPrice: { type: Number, required: true, min: 0 },
  costPrice: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 },
});

const invoiceSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    serialNumber: { type: String, required: true },
    type: { type: String, enum: ['purchase', 'sale'], required: true },

    supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
    customerName: { type: String, default: '' },

    items: [invoiceItemSchema],

    subtotal: { type: Number, required: true, default: 0 },
    discount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, default: 0 },

    paidAmount: { type: Number, default: 0, min: 0 },
    remainingAmount: { type: Number, default: 0 },

    paymentStatus: {
      type: String,
      enum: ['paid', 'partial', 'unpaid'],
      default: 'unpaid',
    },

    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

invoiceSchema.index({ company: 1, serialNumber: 1 }, { unique: true });

invoiceSchema.pre('validate', async function (next) {
  if (this.isNew && !this.serialNumber) {
    const prefix = this.type === 'purchase' ? 'PUR' : 'SAL';
    const count = await mongoose.model('Invoice').countDocuments({
      company: this.company,
      type: this.type,
    });
    const year = new Date().getFullYear().toString().slice(-2);
    this.serialNumber = `${prefix}-${year}-${String(count + 1).padStart(5, '0')}`;
  }

  this.subtotal = this.items.reduce((s, i) => s + (i.total || 0), 0);
  this.total = Math.max(0, this.subtotal - (this.discount || 0));
  this.remainingAmount = Math.max(0, this.total - (this.paidAmount || 0));

  if (this.paidAmount <= 0) this.paymentStatus = 'unpaid';
  else if (this.paidAmount >= this.total) this.paymentStatus = 'paid';
  else this.paymentStatus = 'partial';

  next();
});

module.exports = mongoose.model('Invoice', invoiceSchema);

const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    serialNumber: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      required: [true, 'اسم الصنف مطلوب'],
      trim: true,
    },
    packagingType: {
      type: String,
      required: [true, 'نوع التعبئة مطلوب'],
      trim: true,
    },
    // مخزون الصنف يُخزَّن بوحدة التعبئة الأساسية (مثلاً علبة)، ويسمح بالكسور.
    // factor = عدد الوحدات الأصغر الموجودة داخل وحدة التعبئة الأساسية.
    units: {
      type: [{
        name: { type: String, required: true, trim: true },
        factor: { type: Number, required: true, min: 0.000001 },
      }],
      default: function () {
        return this.packagingType ? [{ name: this.packagingType, factor: 1 }] : [];
      },
    },
    openingBalance: {
      type: Number,
      required: [true, 'الرصيد الافتتاحي مطلوب'],
      min: 0,
      default: 0,
    },
    currentBalance: {
      type: Number,
      default: 0,
    },
    purchasePrice: {
      type: Number,
      required: [true, 'سعر الشراء مطلوب'],
      min: 0,
    },
    sellingPrice: {
      type: Number,
      required: [true, 'سعر البيع مطلوب'],
      min: 0,
    },
    barcode: {
      type: String,
      trim: true,
      default: '',
    },
    images: [
      {
        type: String,
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

// الرقم المسلسل فريد داخل الشركة فقط
productSchema.index({ company: 1, serialNumber: 1 }, { unique: true });

productSchema.pre('validate', async function (next) {
  if (this.isNew && !this.serialNumber) {
    const count = await mongoose.model('Product').countDocuments({ company: this.company });
    const year = new Date().getFullYear().toString().slice(-2);
    this.serialNumber = `WH-${year}-${String(count + 1).padStart(5, '0')}`;
  }
  if (!Array.isArray(this.units) || this.units.length === 0) {
    this.units = [{ name: this.packagingType || 'وحدة', factor: 1 }];
  }
  // وحدة الأساس دائمًا أول وحدة ومعاملها 1
  this.units = this.units.filter((u) => u && String(u.name || '').trim());
  if (!this.units.some((u) => Number(u.factor) === 1)) {
    this.units.unshift({ name: this.packagingType || 'وحدة', factor: 1 });
  }
  const names = new Set();
  for (const unit of this.units) {
    unit.name = String(unit.name).trim();
    unit.factor = Number(unit.factor);
    if (!unit.name || !Number.isFinite(unit.factor) || unit.factor <= 0 || names.has(unit.name)) {
      this.invalidate('units', 'تعريف الوحدات غير صالح أو يوجد اسم وحدة مكرر');
      break;
    }
    names.add(unit.name);
  }
  if (this.isNew) {
    this.currentBalance = Number(this.openingBalance) || 0;
  }
  next();
});

module.exports = mongoose.model('Product', productSchema);
